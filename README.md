# Zoot artwork

Owned image mirror for [Zoot Randomizer](https://github.com/AK-RANDOM/zoot-randomizer-arknights). The app fetches images from this repository on demand, rather than depending on upstream repositories at runtime.

Includes operator/default/skin avatars and portraits, account profile avatars, class/subclass/faction icons, Integrated Strategies squad and voucher artwork, and temporary-recruit artwork. Locally shipped UI artwork/fonts remain in the application repository.

`manifest.json` maps stable logical image names to immutable SHA-256 objects under `objects/`. Logical names remain case-sensitive in the manifest; only hexadecimal hashes become filesystem names, avoiding upstream filename collisions on Windows. Manifest records preserve upstream provenance. Objects and old valid entries are retained; the sync never deletes images just because upstream becomes unavailable. Clients validate manifest identity and downloaded PNG checksums before caching them. Changing one image does not invalidate unrelated content-addressed caches.

## Sync

The scheduled workflow runs daily at **12:00 Asia/Jakarta** (05:00 UTC), with manual dispatch available. It imports public images using current immutable source revisions and the application's current IS catalog. All PNG chunks/CRCs, byte limits, and source Git blob IDs (where available) are checked before publication. Failed downloads/invalid PNGs fail the run without changing the published manifest. Only actual image/inventory changes produce commits. The application daily job waits for this workflow, then updates independent main/dev data selections after CI.

To run locally with Node 24 and an application checkout:

```text
node --experimental-transform-types .github/scripts/sync.mts --store . --app <application-checkout>
```

This prepares files locally; it never commits or pushes by itself. The workflow stages only `objects` and `manifest.json`. The initial application integration requires one approved client/workflow upgrade. Subsequent runtime manifest refreshes can supply new images without an executable update.

## Provenance

Public input repositories:

- [yuanyan3060/ArknightsGameResource](https://github.com/yuanyan3060/ArknightsGameResource): operator/skin avatars and portraits.
- [fexli/ArknightsResource](https://github.com/fexli/ArknightsResource): account avatars.
- [PuppiizSunniiz/Arknight-Images](https://github.com/PuppiizSunniiz/Arknight-Images): class/subclass/faction icons.
- [ArknightsAssets/ArknightsAssets](https://github.com/ArknightsAssets/ArknightsAssets) and [ArknightsAssets/ArknightsAssets2](https://github.com/ArknightsAssets/ArknightsAssets2): IS squad/voucher/temporary-recruit artwork at the app's selected revisions.

Arknights and its artwork belong to their respective rights holders. This repository does not claim ownership of mirrored game artwork or relicense it. See the per-file source URLs in the manifest and the upstream repositories for their notices. The mirror remains dependent on GitHub hosting; keep a separate backup for recovery.
