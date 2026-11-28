# Pickwise

Pickwise is a personal League of Legends draft assistant. It suggests champions based on matchups, ally synergies, and optionally your own match history. The desktop app can sync with the League client during champion select.

Pickwise is based on the original [DraftGap](https://github.com/vigovlugt/draftgap) project, released under the [MIT licence](LICENSE).

## Riot API key (optional)

To import more of your own match history, sign in at [developer.riotgames.com](https://developer.riotgames.com/) to generate a development key or apply for a personal key. Development keys expire every 24 hours. A personal key is for personal use only, not for running a public service.

In the Pickwise desktop app, open **Settings → Personal → Riot API**, save your key, and leave the League client open and signed in. Choose the number of games and select **Import from Riot**. The key is stored in your OS credential store; you can remove it in the same settings. Local League client sync does not require a Riot API key.

