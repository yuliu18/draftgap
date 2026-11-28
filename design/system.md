# Design system

Synced read-only from `apps/frontend/src/index.css` (Tailwind v4 `@theme`). Only values found there are recorded. The Pro UI (`pg`) tokens are the ones the current app uses.

## Colors

| Token | Value | Usage | Source |
| --- | --- | --- | --- |
| `--color-primary` | `#191919` | Legacy dark surface (upstream UI) | `apps/frontend/src/index.css` |
| `--color-secondary` | `#d6b598` | Legacy accent | `apps/frontend/src/index.css` |
| `--color-tertiary` | `#ffd700` | Legacy highlight | `apps/frontend/src/index.css` |
| `--color-background` | `#eeeeee` | Light background | `apps/frontend/src/index.css` |
| `--color-text` | `#f4f4f4` | Legacy text on dark | `apps/frontend/src/index.css` |
| `--color-ally` | `#3b82f6` | Ally team | `apps/frontend/src/index.css` |
| `--color-opponent` | `#ef4444` | Enemy team | `apps/frontend/src/index.css` |
| `--color-winrate-shiggo` | `#ff4e50` | Win rate scale: very low | `apps/frontend/src/index.css` |
| `--color-winrate-meh` | `#fcb1b2` | Win rate scale: low | `apps/frontend/src/index.css` |
| `--color-winrate-okay` | `#fafafa` | Win rate scale: neutral | `apps/frontend/src/index.css` |
| `--color-winrate-good` | `#7ea4f4` | Win rate scale: good | `apps/frontend/src/index.css` |
| `--color-winrate-great` | `#3273fa` | Win rate scale: great | `apps/frontend/src/index.css` |
| `--color-winrate-volxd` | `#ff9b00` | Win rate scale: outlier | `apps/frontend/src/index.css` |
| `--color-pg-bg` | `#0d0f12` | Pro UI: app background | `apps/frontend/src/index.css` |
| `--color-pg-s1` | `#14171c` | Pro UI: panel surface | `apps/frontend/src/index.css` |
| `--color-pg-s2` | `#1a1e25` | Pro UI: raised surface, chips | `apps/frontend/src/index.css` |
| `--color-pg-s3` | `#222730` | Pro UI: hover surface | `apps/frontend/src/index.css` |
| `--color-pg-ln` | `#262b34` | Pro UI: divider | `apps/frontend/src/index.css` |
| `--color-pg-ln2` | `#363d4a` | Pro UI: control border | `apps/frontend/src/index.css` |
| `--color-pg-tx` | `#e6e9ee` | Pro UI: primary text | `apps/frontend/src/index.css` |
| `--color-pg-mu` | `#9aa3b0` | Pro UI: secondary text | `apps/frontend/src/index.css` |
| `--color-pg-dim` | `#8a93a0` | Pro UI: tertiary text | `apps/frontend/src/index.css` |
| `--color-pg-ac` | `#4c9bff` | Pro UI: accent, primary actions | `apps/frontend/src/index.css` |
| `--color-pg-ac-hover` | `#6aaeff` | Pro UI: accent hover | `apps/frontend/src/index.css` |
| `--color-pg-ac-ink` | `#06111f` | Pro UI: text on accent | `apps/frontend/src/index.css` |
| `--color-pg-acb` | `#10233d` | Pro UI: accent tint background | `apps/frontend/src/index.css` |
| `--color-pg-pos` | `#4cc38a` | Pro UI: positive / wins | `apps/frontend/src/index.css` |
| `--color-pg-neg` | `#ef6f6a` | Pro UI: negative / loses | `apps/frontend/src/index.css` |
| `--color-pg-warn` | `#d9a441` | Pro UI: warning | `apps/frontend/src/index.css` |
| `--color-pg-red-ln` | `#5b2a2a` | Pro UI: negative border | `apps/frontend/src/index.css` |

## Typography

| Token | Value | Usage | Source |
| --- | --- | --- | --- |
| `--font-pro` | `-apple-system, "SF Pro Text", system-ui, "Segoe UI", Roboto, sans-serif` | Pro UI text | `apps/frontend/src/index.css` |
| `--font-header` | `"Oswald", sans-serif` | Upstream headings and dialog titles | `apps/frontend/src/index.css` |
| `--font-body` | `"OpenSans", -apple-system, BlinkMacSystemFont, Segoe UI, Roboto, Oxygen, Ubuntu, Cantarell, Fira Sans, Droid Sans, Helvetica Neue, sans-serif` | Upstream body text | `apps/frontend/src/index.css` |

Observed sizes in the Pro UI components (Tailwind classes, not tokens): 11 px labels, 12-13 px body, 16 px brand in the top bar.

## Motion

| Token | Value | Usage | Source |
| --- | --- | --- | --- |
| `--animate-enter` | `enter 0.15s ease-out` | Enter/leave transitions | `apps/frontend/src/index.css` |
| `--animate-leave` | `leave 0.1s ease-in forwards` | Enter/leave transitions | `apps/frontend/src/index.css` |
| `--animate-dialog-enter` | `enter 0.3s ease-out` | Enter/leave transitions | `apps/frontend/src/index.css` |
| `--animate-dialog-leave` | `leave 0.2s ease-in forwards` | Enter/leave transitions | `apps/frontend/src/index.css` |
| `--animate-enter-opacity` | `enter-opacity 0.15s ease-out` | Enter/leave transitions | `apps/frontend/src/index.css` |
| `--animate-leave-opacity` | `leave-opacity 0.1s ease-in forwards` | Enter/leave transitions | `apps/frontend/src/index.css` |

## Spacing, radius, shadows

No tokens are declared; components use Tailwind defaults (radius `rounded-md` 6 px and `rounded-lg` 8 px on panels, 1 px borders in `--color-pg-ln`). Not recorded as tokens.

## Component rules

- Panels: `--color-pg-s1` surface, 1 px `--color-pg-ln` border, 8 px radius, 40 px header with an 12 px semibold title in `--color-pg-mu`.
- Primary button: `--color-pg-ac` fill, `--color-pg-ac-ink` text; secondary: `--color-pg-ln2` border.
- Positive / negative values: `--color-pg-pos` / `--color-pg-neg`.
