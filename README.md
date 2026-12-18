# Zoot artwork gallery

Owned image mirror for [Zoot Randomizer](https://github.com/AK-RANDOM/zoot-randomizer-arknights). The app fetches images from this repository on demand, rather than depending on upstream repositories at runtime.

Includes operator/default/skin avatars and portraits, account profile avatars, class/subclass/faction icons, Integrated Strategies squad and voucher artwork, and temporary-recruit artwork. `app-assets/` also archives the locally bundled branding, Hope, promotion, and Draft icons; the app continues bundling those local images. Fonts remain in the application repository.

**[Browse all artwork by operator and category →](BROWSE.md)**

```text
operators/               Default operator avatars and portraits, grouped by name
skins/                   Skin images, grouped by operator and skin name
integrated-strategies/   Named IS themes, squads, vouchers, and temporary recruits
account-avatars/         Account profile images
app-assets/              Bundled app branding and interface artwork
ui/                      Class, subclass, and faction icons
```

Operator folders preserve names such as `Kal'tsit Esperanta` and `Amiya (Guard)`. Defaults use `portrait_e0.png`, `avatar_e0.png`, and the available e1/e2 phases. E0/E1 requests sharing one art resolve to the same file. Skin names are lowercase with underscores, for example `portrait_the_legend_seeker.png`; explicitly declared second art uses `portrait_the_legend_seeker#2.png`. Avatars follow the same rule. Non-English names remain readable when no English name exists.

Only roster/default/skin references used by the app are selected, including source-declared alternate art for those skins. NPCs, unrelated source images and excluded IS recruits are not imported. The browse index links every operator to all of their artwork.

`manifest.json` is the readable inventory for the app; `current.json` selects a validated Git snapshot. Clients request named files from that exact snapshot, so updates cannot change images underneath an older manifest. Checksums remain in the inventory and client cache rather than becoming the artwork filenames. Removed app references are pruned from the current snapshot. A missing required image fails publication; previously published immutable snapshots remain available.

## Sync

The primary scheduled workflow runs daily at **12:00 Asia/Jakarta** (05:00 UTC), with a **12:17** catch-up trigger and manual dispatch available. The built-in job token is available during metadata preparation as well as image import/publication, so the app producer can authenticate GitHub API source lookups. It first builds and validates fresh metadata with the released main producer, then imports only referenced images using immutable source revisions and the application's current IS catalog. All PNG chunks/CRCs, byte limits, and source Git blob IDs (where available) are checked before publication. Failed downloads/invalid PNGs fail the run without changing the published manifest. Only actual image/inventory changes produce commits. The application daily job waits for this workflow, then updates independent main/dev data selections after CI.

To run locally with Node 24 and an application checkout:

```text
node --experimental-transform-types .github/scripts/sync.mts --store . --app <application-checkout>
```

This prepares files locally; it never commits or pushes by itself. The publisher commits only the readable image collections and inventory, then advances `current.json` to that validated snapshot. The initial application integration requires one approved client/workflow upgrade. Subsequent runtime manifest refreshes can supply new images without an executable update.

## Provenance

Public input repositories:

- [yuanyan3060/ArknightsGameResource](https://github.com/yuanyan3060/ArknightsGameResource): operator/skin avatars and portraits.
- [fexli/ArknightsResource](https://github.com/fexli/ArknightsResource): account avatars.
- [PuppiizSunniiz/Arknight-Images](https://github.com/PuppiizSunniiz/Arknight-Images): class/subclass/faction icons.
- [ArknightsAssets/ArknightsAssets](https://github.com/ArknightsAssets/ArknightsAssets) and [ArknightsAssets/ArknightsAssets2](https://github.com/ArknightsAssets/ArknightsAssets2): IS squad/voucher/temporary-recruit artwork at the app's selected revisions.

Arknights and its artwork belong to their respective rights holders. This repository does not claim ownership of mirrored game artwork or relicense it. See the per-file source URLs in the manifest and the upstream repositories for their notices. The mirror remains dependent on GitHub hosting; keep a separate backup for recovery.

## Stage maps and enemies

The [stage and enemy reference library](STAGE-ENEMY.md) contains all 3,254 map PNGs and 1,874 enemy PNGs available in the pinned upstream snapshot, with browse indexes, source URLs, dimensions and verified checksums.
