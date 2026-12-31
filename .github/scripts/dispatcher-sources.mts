import { existsSync, statSync } from "node:fs";
import { join } from "node:path";

// The scheduled importer follows released Dispatcher main. Select a whole layout
// before network work so a partial migration cannot mix in stale legacy files.
export function dispatcherSources(appRoot: string) {
  const shared = join(appRoot, "src/shared");
  const grouped = existsSync(join(shared, "is-starter"));
  function source(current: string, legacy: string) {
    const path = join(shared, grouped ? current : legacy);
    if (!statSync(path, { throwIfNoEntry: false })?.isFile())
      throw new Error("Missing Dispatcher artwork input: " + path);
    return path;
  }
  return {
    download: source("artwork/artworkDownload.ts", "artworkDownload.ts"),
    catalog: source(
      "is-starter/isStarterCatalog.json",
      "isOpeningCatalog.json",
    ),
    registry: source(
      "is-starter/isStarterTemporaryOperators.ts",
      "isOpeningTemporaryOperators.ts",
    ),
    pin: source("data-package/dataPackagePin.ts", "dataPackagePin.ts"),
    avatar: source("artwork/operatorAvatar.ts", "operatorAvatar.ts"),
    icons: source("operators/operatorAssets.ts", "operatorAssets.ts"),
  };
}

export function temporaryRecruitIds(registry: string) {
  const ids = [
    ...registry.matchAll(/^\s*\['(char_[a-z0-9_]+)',[^\n]+, 3\],/gm),
  ].map((match) => match[1]);
  if (!ids.length || new Set(ids).size !== ids.length)
    throw new Error("Missing or duplicate temporary recruit IDs");
  return ids;
}
