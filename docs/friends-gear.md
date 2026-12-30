# WoW Forever friends gear tracker

The tracker is a separate static page, `friends-gear.html`. It reads the published index, one current snapshot per character, and append-only daily history under `data/wow-forever-gear/`. The existing WoW and PoE feeds and `deploy-site.yml` workflow are unchanged. The Pages build allowlist includes the new page and active tracker data.

## Configure friends

Edit `data/wow-forever-friends.json`. Each entry needs a display name, a lowercase realm-free `firstname-surname` slug, and a region (`us`, `eu`, `kr`, or `tw`). For example

```json
[{ "name": "Bo Flexin", "slug": "bo-flexin", "region": "us" }]
```

Add or remove entries in that one file. Removal hides the character after the next successful run; historical files remain in the repository. This repository and its Pages site are public, so obtain friends’ agreement before adding their characters. Removing an entry does not erase public Git history.

## Configure GitHub Secrets

Create a Battle.net developer API client at https://develop.battle.net/. In the repository, open **Settings → Secrets and variables → Actions → New repository secret** and add `BLIZZARD_CLIENT_ID` and `BLIZZARD_CLIENT_SECRET`. Enter the values in GitHub’s secret form. Never put them in source files, browser code, logs, or chat.

The workflow uses the OAuth client-credentials grant at `https://oauth.battle.net/token` and sends the bearer token only to the selected regional Blizzard API host. It requests the profile and equipment with `profile-forever-{region}`. Portrait and item-media requests are optional and can be unavailable.

## Verify the API and run

1. Open **Actions → Update WoW Forever friends gear → Run workflow** on `main`.
2. Select **probe_only** for the first run. It logs response field names and counts, validates the expected profile/equipment shape, and writes no snapshots.
3. If the probe passes, run again with **probe_only** cleared. The job commits data to `main` and requests the existing Pages deployment when data changes.
4. Check the tracker and both workflow runs. Scheduled updates run daily at 04:43 UTC and can be delayed by GitHub.

The workflow requires permission to write repository contents and dispatch the existing Pages workflow. Branch protection or organization policies may block the bot push. In that case use a reviewed data PR or an approved repository ruleset arrangement; do not bypass protections. The workflow never force-pushes. If a push races another commit it fails safely and can be rerun.

The Forever API is evolving. An unauthenticated request was not sufficient to verify the live response during development. The parser follows the observed `equipped_items`, `slot.type`, `item.id`, `quality.type` and optional `level.value` shape documented in community examples. Run the authenticated probe before relying on the tracker. A missing or unrecognized response is treated as a failed update, preserving the previous snapshot.

## Calculations and limitations

Total is the sum of known item levels for equipped slots, excluding shirt and tabard. Average is that total divided by the number of those equipped slots. Empty slots do not count. If any counted item lacks a level, both metrics are unavailable to avoid misleading comparisons. Blizzard’s separately reported equipped level is stored when provided and can use different rules. A two-handed weapon counts once in the calculated average. The API has been reported to omit item levels for some Forever characters, so charts can remain unavailable until Blizzard supplies them.

Each UTC day keeps the first successful snapshot. Later runs can refresh the current view without overwriting that day’s history. The 7, 30 and 90 day views compare to the closest available earlier snapshot at or before the requested start, or the earliest available snapshot if history is shorter. Slot changes are observed at snapshot time, so the exact in-game equip time is unknown. Equal-level or unknown-level replacements are not labeled upgrades. Blizzard may update character data after logout; the last logout is displayed when provided.

## Local tests

Run `node --test scripts/build-site.test.mjs scripts/friends-gear.test.mjs` with Node.js 22. The tests use synthetic API responses. For an authenticated local check, supply the two environment variables securely and run `node scripts/update-wow-forever-gear.mjs --probe` from the repository. The normal update command writes local JSON files.
