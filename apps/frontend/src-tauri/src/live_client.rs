//! Read-only access to the official Live Client Data API that the League game
//! serves on loopback (`https://127.0.0.1:2999`) while a game is running.
//! Only two GET paths are ever requested; host, port and paths are constants.

use std::{future::Future, time::Duration};

use reqwest::Client;
use serde_json::{json, Value};

const LIVE_CLIENT_ORIGIN: &str = "https://127.0.0.1:2999";
const ACTIVE_PLAYER_PATH: &str = "/liveclientdata/activeplayername";
const PLAYER_LIST_PATH: &str = "/liveclientdata/playerlist";
const REQUEST_TIMEOUT: Duration = Duration::from_secs(2);
const MAX_BODY: u64 = 2 * 1024 * 1024;

/// What one request returned, before the body is checked.
#[derive(Clone, Debug)]
enum Reply {
    /// Nothing listens on the port (no game) or the connection was refused.
    Unreachable,
    /// A response. The body is `Null` when it was not read (non-2xx, such as
    /// 404/503 while the game loads) or was not JSON.
    Response(u16, Value),
}

fn success_body(reply: Reply) -> Option<Value> {
    match reply {
        Reply::Response(status, body) if (200..300).contains(&status) => Some(body),
        _ => None,
    }
}

async fn live_game_with<F, Fut>(fetch: F) -> Result<Value, String>
where
    F: Fn(&'static str) -> Fut,
    Fut: Future<Output = Result<Reply, String>>,
{
    let name = match success_body(fetch(ACTIVE_PLAYER_PATH).await?) {
        Some(Value::String(name)) => name,
        _ => return Ok(Value::Null),
    };
    let players = match success_body(fetch(PLAYER_LIST_PATH).await?) {
        Some(players @ Value::Array(_)) => players,
        _ => return Ok(Value::Null),
    };
    Ok(json!({"activePlayerName": name, "players": players}))
}

fn build_client() -> Result<Client, String> {
    // Riot's local certificate is self-signed. Accepting it is only
    // acceptable because the host is the fixed loopback literal above; this
    // client is never used for anything else (not the LCU client, not Riot's
    // web API).
    Client::builder()
        .danger_accept_invalid_certs(true)
        .timeout(REQUEST_TIMEOUT)
        .no_proxy()
        .retry(reqwest::retry::never())
        .redirect(reqwest::redirect::Policy::none())
        .build()
        .map_err(|_| "Could not build the Live Client HTTP client".to_owned())
}

async fn fetch_path(client: &Client, path: &'static str) -> Result<Reply, String> {
    let response = match client
        .get(format!("{LIVE_CLIENT_ORIGIN}{path}"))
        .send()
        .await
    {
        Ok(response) => response,
        Err(error) if error.is_connect() => return Ok(Reply::Unreachable),
        Err(_) => return Err("Could not read the Live Client Data API".to_owned()),
    };
    let status = response.status();
    if !status.is_success() {
        return Ok(Reply::Response(status.as_u16(), Value::Null));
    }
    if response
        .content_length()
        .is_some_and(|size| size > MAX_BODY)
    {
        return Err("Live Client Data response is too large".to_owned());
    }
    let bytes = response
        .bytes()
        .await
        .map_err(|_| "Could not read the Live Client Data response".to_owned())?;
    if bytes.len() as u64 > MAX_BODY {
        return Err("Live Client Data response is too large".to_owned());
    }
    Ok(Reply::Response(
        status.as_u16(),
        serde_json::from_slice(&bytes).unwrap_or(Value::Null),
    ))
}

/// The active player's name and the ten players of the running game, or
/// `null` when there is no game or it is still loading.
#[tauri::command]
pub async fn get_live_game() -> Result<Value, String> {
    let client = build_client()?;
    live_game_with(|path| fetch_path(&client, path)).await
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;
    use std::sync::{Arc, Mutex};

    fn run(
        replies: Vec<(&'static str, Result<Reply, String>)>,
    ) -> (Result<Value, String>, Vec<&'static str>) {
        let calls = Arc::new(Mutex::new(vec![]));
        let seen = calls.clone();
        let result = tauri::async_runtime::block_on(live_game_with(move |path| {
            seen.lock().unwrap().push(path);
            let reply = replies
                .iter()
                .find(|(p, _)| *p == path)
                .map(|(_, r)| r.clone())
                .unwrap_or_else(|| Err("unexpected".to_owned()));
            std::future::ready(reply)
        }));
        let calls = calls.lock().unwrap().clone();
        (result, calls)
    }

    fn body(path: &'static str, value: Value) -> (&'static str, Result<Reply, String>) {
        (path, Ok(Reply::Response(200, value)))
    }

    #[test]
    fn both_present_returns_the_object() {
        let players = json!([{"championName": "Jinx", "team": "CHAOS"}]);
        let (result, _) = run(vec![
            body(ACTIVE_PLAYER_PATH, json!("Me#EUW")),
            body(PLAYER_LIST_PATH, players.clone()),
        ]);
        assert_eq!(
            result.unwrap(),
            json!({"activePlayerName": "Me#EUW", "players": players})
        );
    }

    #[test]
    fn closed_port_is_null() {
        let (result, _) = run(vec![
            (ACTIVE_PLAYER_PATH, Ok(Reply::Unreachable)),
            (PLAYER_LIST_PATH, Ok(Reply::Unreachable)),
        ]);
        assert_eq!(result.unwrap(), Value::Null);
    }

    #[test]
    fn non_success_status_is_null_for_either_request() {
        for status in [404, 503, 500] {
            let (first, _) = run(vec![
                (ACTIVE_PLAYER_PATH, Ok(Reply::Response(status, json!([])))),
                body(PLAYER_LIST_PATH, json!([])),
            ]);
            assert_eq!(first.unwrap(), Value::Null, "{status}");
            let (second, _) = run(vec![
                body(ACTIVE_PLAYER_PATH, json!("Me")),
                (PLAYER_LIST_PATH, Ok(Reply::Response(status, json!([])))),
            ]);
            assert_eq!(second.unwrap(), Value::Null, "{status}");
        }
    }

    #[test]
    fn wrong_body_types_are_null() {
        let cases = [
            (json!(5), json!([])),
            (json!(null), json!([])),
            (json!({"a": 1}), json!([])),
            (json!("Me"), json!({"players": []})),
            (json!("Me"), json!("text")),
            (json!("Me"), json!(null)),
        ];
        for (name, players) in cases {
            let (result, _) = run(vec![
                body(ACTIVE_PLAYER_PATH, name.clone()),
                body(PLAYER_LIST_PATH, players.clone()),
            ]);
            assert_eq!(result.unwrap(), Value::Null, "{name} {players}");
        }
    }

    #[test]
    fn unexpected_failure_is_an_error() {
        let (result, _) = run(vec![
            body(ACTIVE_PLAYER_PATH, json!("Me")),
            (PLAYER_LIST_PATH, Err("boom".to_owned())),
        ]);
        assert_eq!(result.unwrap_err(), "boom");
    }

    #[test]
    fn requests_exactly_the_two_read_only_paths() {
        let (_, calls) = run(vec![
            body(ACTIVE_PLAYER_PATH, json!("Me")),
            body(PLAYER_LIST_PATH, json!([])),
        ]);
        assert_eq!(
            calls,
            vec![
                "/liveclientdata/activeplayername",
                "/liveclientdata/playerlist"
            ]
        );
        assert_eq!(
            LIVE_CLIENT_ORIGIN, "https://127.0.0.1:2999",
            "the host is a fixed loopback literal"
        );
    }

    #[test]
    fn a_missing_game_stops_after_the_first_request() {
        let (result, calls) = run(vec![(ACTIVE_PLAYER_PATH, Ok(Reply::Unreachable))]);
        assert_eq!(result.unwrap(), Value::Null);
        assert_eq!(calls, vec![ACTIVE_PLAYER_PATH]);
    }
}
