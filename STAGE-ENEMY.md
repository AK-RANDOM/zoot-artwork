# Stage and enemy image library

Mirrors every PNG listed in the map/ and enemy/ trees of [yuanyan3060/ArknightsGameResource](https://github.com/yuanyan3060/ArknightsGameResource/tree/b1bb990f68e51b7f085516371021e5bdd8a8b653) at commit b1bb990f68e51b7f085516371021e5bdd8a8b653.

- [3,254 stage maps](maps/INDEX.md), stored under maps/ with upstream stage IDs.
- [1,874 enemy images](enemies/INDEX.md), stored under enemies/ with upstream enemy IDs.
- Total source image bytes: 446,601,416 (about 426 MiB).

This is complete for the available images in that source snapshot, including its variants. It does not imply that every game stage or enemy has an exported image. Filenames preserve the upstream IDs.

The earlier December/January map previews remain as .webp files in maps/, and the challenge-specific bosses/ references remain available. This import adds the full PNG library without changing those files.

## Inventory and validation

[stage-enemy-source.json](stage-enemy-source.json) records the pinned source trees, filenames, byte counts, and Git blob hashes.

[stage-enemy-manifest.json](stage-enemy-manifest.json) records every mirrored image's source URL, byte count, Git blob hash, SHA-256 checksum, and PNG dimensions. Publication requires every source file to match its expected size and Git blob hash and have a PNG signature and IHDR header. Failed downloads stop publication; reruns reuse only files that pass verification.

This is a reference library separate from the application's operator artwork manifest (manifest.json) and its active snapshot pointer (current.json). Importing the library does not bundle all images into the application.

## Reproduce or verify

With Node.js 24 or later, run: node scripts/mirror-stage-enemy.mjs

The script is pinned to the snapshot above. It resumes partial downloads, verifies existing images, regenerates the manifest, and writes browse indexes. It does not commit or push.

Stage map pixels retain their original dimensions. Check the preview/camera conventions of a consuming app before choosing display proportions; a texture's stored dimensions alone may not represent the intended map framing.

Arknights and its artwork belong to their respective rights holders. This mirror does not claim ownership or relicense the images; consult the source repository for its notices.
