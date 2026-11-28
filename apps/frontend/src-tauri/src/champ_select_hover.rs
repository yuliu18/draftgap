//! Explicit champion hover only: never lock in or retry a write.

use reqwest::{Method, StatusCode};
use serde_json::{json, Value};
use std::time::Duration;

use crate::{get_lcu_response_with_timeout, lcu_import::lcu_write, AppState};

const SESSION_PATH: &str = "lol-champ-select/v1/session";
const READ_TIMEOUT: Duration = Duration::from_secs(3);

fn current_action_id(session: &Value, kind: &str) -> Option<i64> {
    let local = session["localPlayerCellId"]
        .as_i64()
        .filter(|id| *id >= 0)?;
    let mut current = None;
    for group in session["actions"].as_array()? {
        for action in group.as_array()? {
            if action["actorCellId"].as_i64() == Some(local)
                && action["isInProgress"].as_bool() == Some(true)
                && action["completed"].as_bool() == Some(false)
                && action["type"].as_str() == Some(kind)
            {
                if current.is_some() {
                    return None;
                }
                current = Some(action["id"].as_i64().filter(|id| *id >= 0)?);
            }
        }
    }
    current
}

fn hover_body(champion_id: i64) -> Value {
    json!({ "championId": champion_id })
}

fn check_availability(ids: &Value, champion_id: i64) -> Result<(), &'static str> {
    let bad = "client_error: champion availability";
    let list = ids.as_array().ok_or(bad)?;
    let mut found = false;
    for id in list {
        let id = id.as_i64().filter(|id| *id > 0).ok_or(bad)?;
        found |= id == champion_id;
    }
    if found {
        Ok(())
    } else {
        Err("champion_unavailable")
    }
}

async fn read(
    state: &tauri::State<'_, AppState>,
    path: &str,
    failure: &str,
) -> Result<Value, String> {
    get_lcu_response_with_timeout(state, path, Some(READ_TIMEOUT))
        .await
        .map_err(|err| {
            if err.starts_with("Could not get lcu data:")
                || (err.starts_with("Could not get response:") && !err.contains("timed out"))
            {
                "client_not_running".to_owned()
            } else {
                format!("client_error: {failure}")
            }
        })
}

#[tauri::command]
pub async fn hover_champion(
    state: tauri::State<'_, AppState>,
    champion_id: i64,
    kind: String,
) -> Result<(), String> {
    if champion_id <= 0 {
        return Err("invalid_input: champion id".to_owned());
    }
    let availability_path = match kind.as_str() {
        "pick" => "lol-champ-select/v1/pickable-champion-ids",
        "ban" => "lol-champ-select/v1/bannable-champion-ids",
        _ => return Err("invalid_input: action kind".to_owned()),
    };

    let session = read(&state, SESSION_PATH, "champ select session").await?;
    if session.is_null() {
        return Err("champ_select_unavailable".to_owned());
    }
    let action_id = current_action_id(&session, &kind).ok_or("not_your_turn")?;

    let ids = read(&state, availability_path, "champion availability").await?;
    check_availability(&ids, champion_id)?;

    let path = format!("{SESSION_PATH}/actions/{action_id}");
    let (status, _) = lcu_write(&state, Method::PATCH, &path, &hover_body(champion_id)).await?;
    match status {
        s if s.is_success() => Ok(()),
        StatusCode::NOT_FOUND | StatusCode::FORBIDDEN => Err("champ_select_unavailable".to_owned()),
        _ => Err(format!("client_error: hover returned {status}")),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn patch_body_only_sets_champion_id() {
        assert_eq!(hover_body(89), json!({"championId": 89}));
    }

    #[test]
    fn only_the_local_in_progress_uncompleted_action_of_the_requested_kind_is_used() {
        let session = json!({"localPlayerCellId": 0, "actions": [
            [
                {"id": 0, "actorCellId": 1, "isInProgress": true, "completed": false, "type": "pick"},
                {"id": 1, "actorCellId": 0, "isInProgress": true, "completed": true, "type": "pick"},
                {"id": 2, "actorCellId": 0, "isInProgress": false, "completed": false, "type": "pick"}
            ],
            [{"id": 3, "actorCellId": 0, "isInProgress": true, "completed": false, "type": "ban"}]
        ]});
        assert_eq!(current_action_id(&session, "pick"), None);
        assert_eq!(current_action_id(&session, "ban"), Some(3));
        let mut session = session;
        session["actions"][1][0]["type"] = json!("pick");
        assert_eq!(current_action_id(&session, "pick"), Some(3));
        assert_eq!(current_action_id(&session, "ban"), None);
    }

    #[test]
    fn no_actions_or_ambiguous_actions_are_not_writable() {
        let mut session = json!({"localPlayerCellId": 0, "actions": []});
        assert_eq!(current_action_id(&session, "pick"), None);
        session["actions"] = json!([[
            {"id": 0, "actorCellId": 0, "isInProgress": true, "completed": false, "type": "pick"},
            {"id": 1, "actorCellId": 0, "isInProgress": true, "completed": false, "type": "pick"}
        ]]);
        assert_eq!(current_action_id(&session, "pick"), None);
    }

    #[test]
    fn eligibility_requires_a_valid_list_and_membership() {
        assert_eq!(check_availability(&json!([23, 89]), 89), Ok(()));
        assert_eq!(
            check_availability(&json!([23]), 89),
            Err("champion_unavailable")
        );
        assert_eq!(
            check_availability(&json!(null), 89),
            Err("client_error: champion availability")
        );
        assert_eq!(
            check_availability(&json!([89, "23"]), 89),
            Err("client_error: champion availability")
        );
    }
}

/// Edge cases from the independent verification of T43 (S43): malformed or
/// ambiguous sessions and availability lists never lead to a write.
#[cfg(test)]
mod probe_tests {
    use super::*;

    fn a(id: i64, cell: i64, prog: bool, done: bool, ty: &str) -> Value {
        json!({"id": id, "actorCellId": cell, "isInProgress": prog, "completed": done, "type": ty})
    }

    #[test]
    fn body_has_no_completed_field() {
        let b = hover_body(1);
        let o = b.as_object().unwrap();
        assert_eq!(o.len(), 1);
        assert!(o.get("completed").is_none());
    }

    #[test]
    fn local_cell_missing_negative_or_string_writes_nothing() {
        let acts = json!([[a(5, 0, true, false, "pick")]]);
        assert_eq!(current_action_id(&json!({"actions": acts}), "pick"), None);
        assert_eq!(
            current_action_id(&json!({"localPlayerCellId": -1, "actions": acts}), "pick"),
            None
        );
        assert_eq!(
            current_action_id(&json!({"localPlayerCellId": "0", "actions": acts}), "pick"),
            None
        );
        assert_eq!(
            current_action_id(&json!({"localPlayerCellId": 0, "actions": acts}), "pick"),
            Some(5)
        );
    }

    #[test]
    fn missing_fields_or_wrong_types_write_nothing() {
        let s = |act: Value| json!({"localPlayerCellId": 2, "actions": [[act]]});
        assert_eq!(
            current_action_id(
                &s(json!({"id": 1, "actorCellId": 2, "isInProgress": true, "type": "pick"})),
                "pick"
            ),
            None
        );
        assert_eq!(
            current_action_id(
                &s(json!({"id": 1, "actorCellId": 2, "completed": false, "type": "pick"})),
                "pick"
            ),
            None
        );
        assert_eq!(
            current_action_id(
                &s(
                    json!({"id": 1, "actorCellId": 2, "isInProgress": "true", "completed": false, "type": "pick"})
                ),
                "pick"
            ),
            None
        );
        assert_eq!(
            current_action_id(
                &s(
                    json!({"id": "1", "actorCellId": 2, "isInProgress": true, "completed": false, "type": "pick"})
                ),
                "pick"
            ),
            None
        );
        assert_eq!(
            current_action_id(
                &s(
                    json!({"id": -1, "actorCellId": 2, "isInProgress": true, "completed": false, "type": "pick"})
                ),
                "pick"
            ),
            None
        );
        assert_eq!(
            current_action_id(
                &s(
                    json!({"id": 1.5, "actorCellId": 2, "isInProgress": true, "completed": false, "type": "pick"})
                ),
                "pick"
            ),
            None
        );
        assert_eq!(
            current_action_id(&s(a(1, 2, true, false, "ten_bans_reveal")), "ban"),
            None
        );
        assert_eq!(
            current_action_id(&s(a(1, 2, true, false, "Pick")), "pick"),
            None
        );
        assert_eq!(
            current_action_id(&s(a(1, 3, true, false, "pick")), "pick"),
            None
        );
        assert_eq!(
            current_action_id(&s(a(1, 2, true, false, "pick")), "pick"),
            Some(1)
        );
    }

    #[test]
    fn malformed_or_ambiguous_actions_write_nothing() {
        assert_eq!(
            current_action_id(&json!({"localPlayerCellId": 0}), "pick"),
            None
        );
        assert_eq!(
            current_action_id(&json!({"localPlayerCellId": 0, "actions": {}}), "pick"),
            None
        );
        assert_eq!(
            current_action_id(
                &json!({"localPlayerCellId": 0, "actions": [a(1, 0, true, false, "pick")]}),
                "pick"
            ),
            None
        );
        assert_eq!(current_action_id(&json!(null), "pick"), None);
        assert_eq!(
            current_action_id(
                &json!({"localPlayerCellId": 0, "actions": [[a(1, 0, true, false, "pick")], 7]}),
                "pick"
            ),
            None
        );
        assert_eq!(
            current_action_id(
                &json!({"localPlayerCellId": 0, "actions": [[a(1, 0, true, false, "pick")], [a(2, 0, true, false, "pick")]]}),
                "pick"
            ),
            None
        );
        assert_eq!(
            current_action_id(
                &json!({"localPlayerCellId": 0, "actions": [[a(1, 0, true, false, "pick"), a(-2, 0, true, false, "pick")]]}),
                "pick"
            ),
            None
        );
    }

    #[test]
    fn blind_pick_uses_only_the_local_players_action() {
        let s = json!({"localPlayerCellId": 3, "actions": [[
            a(10, 0, true, false, "pick"), a(11, 1, true, false, "pick"),
            a(13, 3, true, false, "pick"), a(14, 4, true, false, "pick")]]});
        assert_eq!(current_action_id(&s, "pick"), Some(13));
        assert_eq!(current_action_id(&s, "ban"), None);
    }

    #[test]
    fn availability_edges() {
        assert_eq!(
            check_availability(&json!([]), 89),
            Err("champion_unavailable")
        );
        assert_eq!(
            check_availability(&json!({"0": 89}), 89),
            Err("client_error: champion availability")
        );
        assert_eq!(
            check_availability(&json!([89, 0]), 89),
            Err("client_error: champion availability")
        );
        assert_eq!(
            check_availability(&json!([89, -1]), 89),
            Err("client_error: champion availability")
        );
        assert_eq!(
            check_availability(&json!([89.0]), 89),
            Err("client_error: champion availability")
        );
        assert_eq!(check_availability(&json!([89, 89]), 89), Ok(()));
        assert_eq!(
            check_availability(&json!("89"), 89),
            Err("client_error: champion availability")
        );
    }
}
