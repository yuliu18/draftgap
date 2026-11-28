use std::time::Duration;

use serde_json::Value;

use crate::{get_lcu_response_with_timeout, AppState};

#[derive(serde::Serialize)]
pub struct OwnRankTiers {
    solo: Option<String>,
    flex: Option<String>,
}

fn tier_for_queue<'a>(response: &'a Value, queue: &str) -> Option<&'a str> {
    let tier = response
        .get("queueMap")?
        .get(queue)?
        .get("tier")?
        .as_str()?;
    match tier {
        "IRON" | "BRONZE" | "SILVER" | "GOLD" | "PLATINUM" | "EMERALD" | "DIAMOND" | "MASTER"
        | "GRANDMASTER" | "CHALLENGER" => Some(tier),
        _ => None,
    }
}

fn tiers(response: &Value) -> OwnRankTiers {
    OwnRankTiers {
        solo: tier_for_queue(response, "RANKED_SOLO_5x5").map(str::to_owned),
        flex: tier_for_queue(response, "RANKED_FLEX_SR").map(str::to_owned),
    }
}

fn own_rank_response(response: Result<Value, String>) -> Result<OwnRankTiers, String> {
    response
        .map(|response| tiers(&response))
        .map_err(|_| "Own rank unavailable".to_owned())
}

#[tauri::command]
pub async fn get_own_rank(state: tauri::State<'_, AppState>) -> Result<OwnRankTiers, String> {
    // A successful response can report neither tier; a failed request can be retried.
    let response = get_lcu_response_with_timeout(
        &state,
        "lol-ranked/v1/current-ranked-stats",
        Some(Duration::from_secs(5)),
    )
    .await;
    own_rank_response(response)
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn distinguishes_client_failure_from_an_unranked_response() {
        assert_eq!(
            own_rank_response(Err("client response body".to_owned()))
                .err()
                .as_deref(),
            Some("Own rank unavailable")
        );
        let unranked = own_rank_response(Ok(json!({"queueMap": {}}))).unwrap();
        assert_eq!(
            serde_json::to_value(unranked).unwrap(),
            json!({"solo": null, "flex": null})
        );
    }

    #[test]
    fn maps_both_current_tiers_and_ignores_highest_rank() {
        let fixture = json!({"queueMap": {
            "RANKED_SOLO_5x5": { "tier": "GOLD", "highestTier": "PLATINUM" },
            "RANKED_FLEX_SR": { "tier": "DIAMOND" }
        }});
        assert_eq!(
            serde_json::to_value(tiers(&fixture)).unwrap(),
            json!({"solo": "GOLD", "flex": "DIAMOND"})
        );
    }

    #[test]
    fn missing_and_invalid_tiers_are_independently_null() {
        for (response, expected) in [
            (
                json!({"queueMap": {"RANKED_FLEX_SR": {"tier": "GOLD"}}}),
                json!({"solo": null, "flex": "GOLD"}),
            ),
            (
                json!({"queueMap": {"RANKED_SOLO_5x5": {"tier": "NONE"}, "RANKED_FLEX_SR": {"tier": "other"}}}),
                json!({"solo": null, "flex": null}),
            ),
            (
                json!({"queueMap": {"RANKED_SOLO_5x5": {"tier": "MASTER"}, "RANKED_FLEX_SR": {"tier": 42}}}),
                json!({"solo": "MASTER", "flex": null}),
            ),
            (Value::Null, json!({"solo": null, "flex": null})),
        ] {
            assert_eq!(serde_json::to_value(tiers(&response)).unwrap(), expected);
        }
    }
}
