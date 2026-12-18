# Stage and enemy image library

Mirrors every PNG listed in the map/ and enemy/ trees of [yuanyan3060/ArknightsGameResource](https://github.com/yuanyan3060/ArknightsGameResource/tree/b1bb990f68e51b7f085516371021e5bdd8a8b653) at commit b1bb990f68e51b7f085516371021e5bdd8a8b653.

- [3,254 stage maps](maps/INDEX.md), stored under maps/ as readable stage codes and titles.
- [1,874 enemy images](enemies/INDEX.md), stored under enemies/ using enemy names.
- Total source image bytes: 446,601,416 (about 426 MiB).

This is complete for the available images in that source snapshot, including its variants. It does not imply that every game stage or enemy has an exported image. Filenames use game names from the pinned English and Chinese metadata. Source-language names remain intact where English labels are unavailable. Variants and duplicate names receive distinguishing suffixes. The manifest retains the original source IDs.

The December/January map previews in maps/ and the challenge-specific bosses/ artwork also use readable filenames. Monthly reference JSON files point to their new paths. Older application releases remain reproducible through their immutable artwork commit references.

## Inventory and validation

[stage-enemy-source.json](stage-enemy-source.json) records the pinned source trees, filenames, byte counts, and Git blob hashes.

[stage-enemy-manifest.json](stage-enemy-manifest.json) records every mirrored image's source URL, byte count, Git blob hash, SHA-256 checksum, and PNG dimensions. Publication requires every source file to match its expected size and Git blob hash and have a PNG signature and IHDR header. Failed downloads stop publication; reruns reuse only files that pass verification.

This is a reference library separate from the application's operator artwork manifest (manifest.json) and its active snapshot pointer (current.json). Importing the library does not bundle all images into the application.

## Reproduce or verify

With Node.js 24 or later, run: node scripts/mirror-stage-enemy.mjs

The script is pinned to the snapshot above. It resumes partial downloads, verifies existing images, regenerates the manifest, and writes browse indexes. It does not commit or push.

Stage map pixels retain their original dimensions. Check the preview/camera conventions of a consuming app before choosing display proportions; a texture's stored dimensions alone may not represent the intended map framing.

Arknights and its artwork belong to their respective rights holders. This mirror does not claim ownership or relicense the images; consult the source repository for its notices.

## Readable naming

[stage-enemy-names.json](stage-enemy-names.json) stores the deterministic source-ID-to-readable-path mapping and naming provenance at ArknightsAssets/ArknightsGamedata commit fe3f9e89b5d2372f200cad8cb3b5b84568eb8273. The importer consumes this mapping, so rerunning it preserves readable names.

Of the 5,128 full-library PNGs, 5,010 have direct game labels and 17 inherit a named base with an explicit variant suffix. The remaining 101 internal, legacy or unlisted images use descriptive identifiers or an explicit Unlabelled label; no missing official title is invented.

[stage-enemy-renames.json](stage-enemy-renames.json) records every old path and its new path, including challenge WebP previews and boss portraits. This is the migration reference for consumers using unpinned filenames.
