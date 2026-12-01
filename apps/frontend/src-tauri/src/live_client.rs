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
    fetch_url(client, &format!("{LIVE_CLIENT_ORIGIN}{path}"), MAX_BODY).await
}

/// `url` is only ever built from the constant origin and paths above; the
/// parameter exists so the classification can be tested on a local server.
async fn fetch_url(client: &Client, url: &str, max_body: u64) -> Result<Reply, String> {
    let mut response = match client.get(url).send().await {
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
        .is_some_and(|size| size > max_body)
    {
        return Err("Live Client Data response is too large".to_owned());
    }
    let mut bytes: Vec<u8> = vec![];
    while let Some(chunk) = response
        .chunk()
        .await
        .map_err(|_| "Could not read the Live Client Data response".to_owned())?
    {
        if (bytes.len() + chunk.len()) as u64 > max_body {
            return Err("Live Client Data response is too large".to_owned());
        }
        bytes.extend_from_slice(&chunk);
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

    // --- fetch_url against a real plain-HTTP server on loopback ---

    use std::io::{Read, Write};
    use std::net::{TcpListener, TcpStream};

    const TEST_CAP: u64 = 1024;

    fn test_client() -> Client {
        Client::builder()
            .timeout(Duration::from_millis(300))
            .no_proxy()
            .retry(reqwest::retry::never())
            .redirect(reqwest::redirect::Policy::none())
            .build()
            .unwrap()
    }

    fn read_request(stream: &mut TcpStream) {
        let mut seen = vec![];
        let mut buf = [0u8; 512];
        while !seen.windows(4).any(|w| w == b"\r\n\r\n") {
            match stream.read(&mut buf) {
                Ok(0) | Err(_) => return,
                Ok(n) => seen.extend_from_slice(&buf[..n]),
            }
        }
    }

    /// Serves one connection with `handler`, returns the URL.
    // Held while a test takes an ephemeral port, so a server started by a
    // parallel test cannot be given the port the closed-port test released.
    static PORT_LOCK: Mutex<()> = Mutex::new(());

    fn serve(handler: impl FnOnce(TcpStream) + Send + 'static) -> String {
        let listener = {
            let _port = PORT_LOCK.lock().unwrap_or_else(|e| e.into_inner());
            TcpListener::bind("127.0.0.1:0").unwrap()
        };
        let url = format!("http://{}/x", listener.local_addr().unwrap());
        std::thread::spawn(move || {
            if let Ok((mut stream, _)) = listener.accept() {
                read_request(&mut stream);
                handler(stream);
            }
        });
        url
    }

    fn canned(raw: String) -> String {
        serve(move |mut stream| {
            let _ = stream.write_all(raw.as_bytes());
        })
    }

    fn http(status: &str, headers: &str, body: &str) -> String {
        format!("HTTP/1.1 {status}\r\n{headers}Connection: close\r\n\r\n{body}")
    }

    fn fetch(url: &str, cap: u64) -> Result<Reply, String> {
        let client = test_client();
        tauri::async_runtime::block_on(fetch_url(&client, url, cap))
    }

    #[test]
    fn fetch_closed_port_is_unreachable() {
        let _port = PORT_LOCK.lock().unwrap_or_else(|e| e.into_inner());
        let listener = TcpListener::bind("127.0.0.1:0").unwrap();
        let url = format!("http://{}/x", listener.local_addr().unwrap());
        drop(listener);
        assert!(matches!(fetch(&url, TEST_CAP), Ok(Reply::Unreachable)));
    }

    #[test]
    fn fetch_silent_server_is_a_timeout_error() {
        let url = serve(|stream| {
            std::thread::sleep(Duration::from_secs(2));
            drop(stream);
        });
        let result = fetch(&url, TEST_CAP);
        assert_eq!(
            result.unwrap_err(),
            "Could not read the Live Client Data API"
        );
    }

    #[test]
    fn fetch_non_success_status_has_a_null_body() {
        for (line, status) in [("404 Not Found", 404), ("503 Service Unavailable", 503)] {
            let url = canned(http(line, "Content-Length: 2\r\n", "{}"));
            match fetch(&url, TEST_CAP) {
                Ok(Reply::Response(got, Value::Null)) => assert_eq!(got, status),
                other => panic!("{line}: {other:?}"),
            }
        }
    }

    #[test]
    fn fetch_json_200_returns_the_value() {
        let body = r#"{"a":[1,2]}"#;
        let url = canned(http(
            "200 OK",
            &format!("Content-Length: {}\r\n", body.len()),
            body,
        ));
        match fetch(&url, TEST_CAP) {
            Ok(Reply::Response(200, value)) => assert_eq!(value, json!({"a": [1, 2]})),
            other => panic!("{other:?}"),
        }
    }

    #[test]
    fn fetch_non_json_200_has_a_null_body() {
        let body = "not json";
        let url = canned(http(
            "200 OK",
            &format!("Content-Length: {}\r\n", body.len()),
            body,
        ));
        assert!(matches!(
            fetch(&url, TEST_CAP),
            Ok(Reply::Response(200, Value::Null))
        ));
    }

    #[test]
    fn fetch_declared_length_over_the_cap_is_an_error() {
        let url = canned(http("200 OK", "Content-Length: 5000\r\n", "{}"));
        assert_eq!(
            fetch(&url, TEST_CAP).unwrap_err(),
            "Live Client Data response is too large"
        );
    }

    #[test]
    fn fetch_chunked_body_over_the_cap_stops_reading() {
        // Endless chunked stream: only a cap enforced while reading ends it
        // with the "too large" error before the timeout does.
        let url = serve(|mut stream| {
            let head = "HTTP/1.1 200 OK\r\nTransfer-Encoding: chunked\r\nConnection: close\r\n\r\n";
            if stream.write_all(head.as_bytes()).is_err() {
                return;
            }
            let chunk = format!("100\r\n{}\r\n", "a".repeat(256));
            for _ in 0..100_000 {
                if stream.write_all(chunk.as_bytes()).is_err() {
                    return;
                }
            }
        });
        assert_eq!(
            fetch(&url, TEST_CAP).unwrap_err(),
            "Live Client Data response is too large"
        );
    }

    #[test]
    fn fetch_chunked_body_within_the_cap_is_read() {
        let url = canned(http(
            "200 OK",
            "Transfer-Encoding: chunked\r\n",
            "4\r\n[1,2\r\n2\r\n]\n\r\n0\r\n\r\n",
        ));
        match fetch(&url, TEST_CAP) {
            Ok(Reply::Response(200, value)) => assert_eq!(value, json!([1, 2])),
            other => panic!("{other:?}"),
        }
    }
}
