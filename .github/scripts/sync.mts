import { operatorLayout } from "./operator-layout.mts";
import * as fs from "node:fs/promises";
import { join, resolve, dirname } from "node:path";
import { pathToFileURL } from "node:url";
import { createHash } from "node:crypto";
import { gunzipSync } from "node:zlib";

const args = process.argv.slice(2);
const option = (key: string, fallback?: string) =>
  args.includes(key) ? args[args.indexOf(key) + 1] : fallback;
const store = resolve(option("--store", ".")!);
const appRoot = resolve(option("--app", ".")!);
const { validArtworkPng } = await import(
  pathToFileURL(join(appRoot, "src/shared/artworkDownload.ts")).href
);
const sha256 = (bytes: Uint8Array | string) =>
  createHash("sha256").update(bytes).digest("hex");
function canonical(value: unknown): string {
  const sort = (v: unknown): unknown =>
    Array.isArray(v)
      ? v.map(sort)
      : v && typeof v === "object"
        ? Object.fromEntries(
            Object.entries(v)
              .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
              .map(([k, x]) => [k, sort(x)]),
          )
        : v;
  return JSON.stringify(sort(value)) + "\n";
}
type Entry = {
  sha256: string;
  bytes: number;
  path: string;
  source: string;
  gitBlob?: string;
};
type Manifest = {
  schemaVersion: 1;
  manifestId: string;
  publishedAt: string;
  assets: Record<string, Entry>;
  variants?: Record<string, string[]>;
};
let previous: Manifest | undefined;
try {
  previous = JSON.parse(
    await fs.readFile(join(store, "manifest.json"), "utf8"),
  );
} catch {
  /* first import */
}
const assets: Record<string, Entry> = {};
const missing: string[] = [];
let downloaded = 0,
  reused = 0;
async function json(url: string) {
  const authenticated =
    !!process.env["GH_TOKEN"] &&
    new URL(url).origin === "https://api.github.com";
  const response = await fetch(url, {
    headers: {
      "User-Agent": "zoot-artwork-importer",
      ...(authenticated
        ? { Authorization: `Bearer ${process.env["GH_TOKEN"]}` }
        : {}),
    },
    signal: AbortSignal.timeout(60_000),
    redirect: authenticated ? "error" : "follow",
  });
  if (!response.ok) throw new Error(`${response.status}: ${url}`);
  return response.json();
}
const roots = new Map<string, Promise<string>>();
async function head(repo: string, ref = "main"): Promise<string> {
  const key = repo + "@" + ref;
  if (!roots.has(key))
    roots.set(
      key,
      json(`https://api.github.com/repos/${repo}/commits/${ref}`).then((v) => {
        if (!/^[a-f0-9]{40}$/.test(v.sha))
          throw new Error("Invalid source revision");
        return v.sha as string;
      }),
    );
  return roots.get(key)!;
}
const trees = new Map<
  string,
  Promise<Array<{ path: string; type: string; sha: string; size?: number }>>
>();
async function tree(repo: string, sha: string) {
  const key = repo + "@" + sha;
  if (!trees.has(key))
    trees.set(
      key,
      json(`https://api.github.com/repos/${repo}/git/trees/${sha}`).then(
        (v) => {
          if (v.truncated || !Array.isArray(v.tree))
            throw new Error("Incomplete source tree");
          return v.tree;
        },
      ),
    );
  return trees.get(key)!;
}
const jobs: Array<{ key: string; source: string; gitBlob?: string }> = [];
async function directory(repo: string, path: string, category: string) {
  const revision = await head(repo);
  let entries = await tree(repo, revision);
  for (const segment of path.split("/")) {
    const child = entries.find((x) => x.path === segment && x.type === "tree");
    if (!child) throw new Error(`Missing image directory ${repo}/${path}`);
    entries = await tree(repo, child.sha);
  }
  for (const file of entries.filter(
    (x) => x.type === "blob" && x.path.toLowerCase().endsWith(".png"),
  )) {
    jobs.push({
      key: `${category}/${file.path}`,
      source: `https://raw.githubusercontent.com/${repo}/${revision}/${path}/${encodeURIComponent(file.path)}`,
      gitBlob: file.sha,
    });
  }
}
await Promise.all([
  directory("yuanyan3060/ArknightsGameResource", "avatar", "avatar"),
  directory("yuanyan3060/ArknightsGameResource", "portrait", "portrait"),
  directory("fexli/ArknightsResource", "avatar/DEFAULT", "profile"),
  directory("PuppiizSunniiz/Arknight-Images", "classes", "class-icons"),
  directory("PuppiizSunniiz/Arknight-Images", "ui/subclass", "subclass-icons"),
  directory("PuppiizSunniiz/Arknight-Images", "factions", "faction-icons"),
]);
const oldRoot =
  "https://raw.githubusercontent.com/ArknightsAssets/ArknightsAssets/c0be4e4428f79c7e87c6889067a6906361ae979b/assets/torappu/dynamicassets";
const newRoot =
  "https://raw.githubusercontent.com/ArknightsAssets/ArknightsAssets2/727b9742c9f09db96e5365edfda5188752a8ab5e/assets/dyn";
const catalog = JSON.parse(
  await fs.readFile(join(appRoot, "src/shared/isOpeningCatalog.json"), "utf8"),
) as Array<{
  id: string;
  name: string;
  number: number;
  squads: Array<{ id: string; name: string; artPath: string }>;
  voucherSets: Array<{ id: string; name: string }>;
}>;
const professions = [
  "all",
  "pioneer",
  "warrior",
  "tank",
  "sniper",
  "caster",
  "medic",
  "support",
  "special",
];
for (const theme of catalog) {
  const root = ["rogue_5", "rogue_6"].includes(theme.id) ? newRoot : oldRoot;
  for (const squad of theme.squads)
    jobs.push({
      key: `is/squad/${squad.id}.png`,
      source: `${root}/ui/rogueliketopic/${squad.artPath}`,
    });
  for (const profession of professions)
    jobs.push({
      key: `is/voucher/${theme.id}_${profession}.png`,
      source: `${root}/arts/ui/rogueliketopic/itempic/${theme.id}_recruit_ticket_${profession}.png`,
    });
  for (const set of theme.voucherSets)
    jobs.push({
      key: `is/voucher-set/${set.id}.png`,
      source: `${newRoot}/arts/ui/rogueliketopic/recruitgrppic/${set.id}.png`,
    });
}
// Only temporary recruits actually used by opening recruitment.
const registry = await fs.readFile(
  join(appRoot, "src/shared/isOpeningTemporaryOperators.ts"),
  "utf8",
);
const ids = [
  ...registry.matchAll(/^\s*\['(char_[a-z0-9_]+)',[^\n]+, 3\],/gm),
].map((match) => match[1]);
for (const id of ids)
  for (const kind of ["avatar", "portrait"])
    jobs.push({
      key: `is/temporary/${kind}/${id}.png`,
      source: `${oldRoot}/arts/${kind === "avatar" ? "charavatars" : "charportraits"}/${id}${kind === "avatar" ? "" : "_1"}.png`,
    });
// Names come from the released metadata selection, never from a development branch.
let dataset: any;
try {
  dataset = JSON.parse(
    await fs.readFile(
      option(
        "--dataset",
        join(appRoot, "resources/bundled-data/operators/operators.json"),
      )!,
      "utf8",
    ),
  );
} catch {
  const pin = await fs.readFile(
    join(appRoot, "src/shared/dataPackagePin.ts"),
    "utf8",
  );
  const digest = pin.match(/packageId: 'sha256:([a-f0-9]{64})'/)?.[1];
  const hash = pin.match(/artifactSha256: '([a-f0-9]{64})'/)?.[1];
  if (!digest || !hash)
    throw new Error("Cannot read released metadata selection");
  const response = await fetch(
    `https://raw.githubusercontent.com/AK-RANDOM/zoot-dispatcher-arknights/refs/heads/codex/data-packages/packages/${digest}/package.json.gz`,
  );
  if (!response.ok) throw new Error("Released metadata labels unavailable");
  const body = gunzipSync(new Uint8Array(await response.arrayBuffer()), {
    maxOutputLength: 16 * 1024 * 1024,
  });
  if (sha256(body) !== hash)
    throw new Error("Released metadata label checksum mismatch");
  dataset = JSON.parse(
    JSON.parse(body.toString("utf8")).files["operators.json"],
  );
}
const slug = (text: string, max = 60) =>
  text
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^A-Za-z0-9_-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, max) || "Unnamed";
const operators = new Map<string, any>(
  dataset.operators.map((op: any) => [op.id, op]),
);
const operatorFolder = (id: string) => operators.get(id)!.name;
const { operatorAvatarSourceFilename } = await import(
  pathToFileURL(join(appRoot, "src/shared/operatorAvatar.ts")).href
);
const revision = dataset.sources.gamedataCnCommit;
if (!/^[a-f0-9]{40}$/.test(revision)) throw new Error("Unpinned skin source");
const rawTable = await json(
  "https://raw.githubusercontent.com/ArknightsAssets/ArknightsGamedata/" +
    revision +
    "/cn/gamedata/excel/skin_table.json",
);
const layout = operatorLayout(
  dataset.operators,
  rawTable.charSkins,
  operatorAvatarSourceFilename,
);
const { CLASS_ICON_FILES, subclassIconFile, factionIconFile } = await import(
  pathToFileURL(join(appRoot, "src/shared/operatorAssets.ts")).href
);
const icons = new Set<string>([
  ...Object.values(CLASS_ICON_FILES).map((file) => "class-icons/" + file),
  ...dataset.operators
    .map((op: any) => subclassIconFile(op.subclass.id))
    .filter(Boolean)
    .map((file: string) => "subclass-icons/" + file),
  ...Object.values(dataset.factionLabels)
    .map((label) => factionIconFile(label))
    .filter(Boolean)
    .map((file) => "faction-icons/" + file),
]);
const selected = jobs.filter((job) =>
  /^(avatar|portrait)\//.test(job.key)
    ? layout.paths.has(job.key)
    : /^(class|subclass|faction)-icons\//.test(job.key)
      ? icons.has(job.key)
      : true,
);
function readablePath(key: string): string {
  const file = key.split("/").at(-1)!,
    stem = file.slice(0, -4);
  if (layout.paths.has(key)) return layout.paths.get(key)!;
  if (key.startsWith("profile/")) return `account-avatars/${file}`;
  if (key.startsWith("class-icons/")) return `ui/classes/${file}`;
  if (key.startsWith("subclass-icons/")) return `ui/subclasses/${file}`;
  if (key.startsWith("faction-icons/")) return `ui/factions/${file}`;
  if (key.startsWith("is/squad/")) {
    const theme = catalog.find((theme) =>
      theme.squads.some((squad) => squad.id === stem),
    )!;
    const squad = theme.squads.find((squad) => squad.id === stem)!;
    return `integrated-strategies/IS${theme.number}-${slug(theme.name, 36)}/squads/${slug(squad.name, 40)}--${stem}.png`;
  }
  if (key.startsWith("is/voucher/")) {
    const theme = catalog.find((theme) => stem.startsWith(theme.id + "_"))!;
    return `integrated-strategies/IS${theme.number}-${slug(theme.name, 36)}/vouchers/${stem.slice(theme.id.length + 1)}.png`;
  }
  if (key.startsWith("is/voucher-set/")) {
    const set = catalog
      .flatMap((theme) => theme.voucherSets)
      .find((set) => set.id === stem);
    return `integrated-strategies/voucher-sets/${slug(set?.name ?? stem)}--${stem}.png`;
  }
  if (key.startsWith("is/temporary/")) {
    const kind = key.split("/")[2];
    const name =
      [...registry.matchAll(/^\s*\['(char_[a-z0-9_]+)', '([^']+)'/gm)].find(
        (match) => match[1] === stem,
      )?.[2] ?? stem;
    return `integrated-strategies/temporary-recruits/${slug(name)}--${stem}/${kind}.png`;
  }
  throw new Error("Unmapped artwork category: " + key);
}
const unique = [
  ...new Map(selected.map((job) => [job.key, job])).values(),
].sort((a, b) => (a.key < b.key ? -1 : 1));
const paths = new Map(unique.map((job) => [job.key, readablePath(job.key)]));
const written = new Map<string, string>();
let next = 0,
  completed = 0;
console.log(
  `Importing/checking ${unique.length} images across all app categories.`,
);
await Promise.all(
  Array.from({ length: 8 }, async () => {
    for (;;) {
      const job = unique[next++];
      if (!job) return;
      const old = previous?.assets[job.key];
      let bytes: Uint8Array | undefined;
      if (
        old &&
        ((job.gitBlob && old.gitBlob === job.gitBlob) ||
          old.source === job.source)
      ) {
        try {
          const cached = await fs.readFile(join(store, old.path));
          if (sha256(cached) === old.sha256 && validArtworkPng(cached))
            bytes = cached;
        } catch {
          /* repair from upstream */
        }
      }
      if (bytes) reused++;
      else {
        for (let attempt = 0; attempt < 3; attempt++) {
          try {
            const response = await fetch(job.source, {
              signal: AbortSignal.timeout(60_000),
            });
            if (response.status === 404 || response.status === 410) break;
            if (!response.ok) throw new Error(`HTTP ${response.status}`);
            if (
              Number(response.headers.get("content-length")) >
              24 * 1024 * 1024
            )
              throw new Error("Image too large");
            const candidate = new Uint8Array(await response.arrayBuffer());
            if (
              candidate.length > 24 * 1024 * 1024 ||
              !validArtworkPng(candidate)
            )
              throw new Error(`Invalid PNG: ${job.key}`);
            if (
              job.gitBlob &&
              createHash("sha1")
                .update(`blob ${candidate.length}\0`)
                .update(candidate)
                .digest("hex") !== job.gitBlob
            )
              throw new Error("Git blob mismatch");
            bytes = candidate;
            break;
          } catch (error) {
            if (attempt === 2) throw error;
          }
        }
        if (bytes) downloaded++;
      }
      if (!bytes) {
        missing.push(job.key);
        if (old)
          throw new Error(
            `Previously available required image disappeared: ${job.key}`,
          );
      } else {
        const hash = sha256(bytes),
          imagePath = paths.get(job.key)!;
        if (
          !resolve(store, imagePath).startsWith(
            store + (process.platform === "win32" ? "\\" : "/"),
          )
        )
          throw new Error("Invalid artwork output path");
        const claimedHash = written.get(imagePath.toLowerCase());
        if (claimedHash && claimedHash !== hash)
          throw new Error(`Different images collide at ${imagePath}`);
        written.set(imagePath.toLowerCase(), hash);
        await fs.mkdir(dirname(join(store, imagePath)), { recursive: true });
        await fs.writeFile(join(store, imagePath), bytes);
        assets[job.key] =
          old?.sha256 === hash && old.path === imagePath
            ? old
            : {
                sha256: hash,
                bytes: bytes.length,
                path: imagePath,
                source: job.source,
                ...(job.gitBlob ? { gitBlob: job.gitBlob } : {}),
              };
      }
      if (++completed % 200 === 0)
        console.log(
          `${completed}/${unique.length}: ${downloaded} downloaded, ${reused} reused`,
        );
    }
  }),
);
for (const key of layout.required)
  if (!assets[key]) throw new Error("Required app image unavailable: " + key);
const variants = Object.fromEntries(
  Object.entries(layout.variants).filter(
    ([base, extras]) => assets[base] && extras.every((key) => assets[key]),
  ),
);
const payload = { schemaVersion: 1 as const, assets, variants };
const manifestId = "sha256:" + sha256(canonical(payload));
const manifest: Manifest = {
  ...payload,
  manifestId,
  publishedAt:
    previous?.manifestId === manifestId
      ? previous.publishedAt
      : new Date().toISOString(),
};
await fs.writeFile(
  join(store, "manifest.json"),
  JSON.stringify(JSON.parse(canonical(manifest)), null, 2) + "\n",
);
const encodePath = (path: string) =>
  path.split("/").map(encodeURIComponent).join("/");
const counts = new Map<string, number>();
for (const entry of Object.values(assets))
  counts.set(
    entry.path.split("/")[0],
    (counts.get(entry.path.split("/")[0]) ?? 0) + 1,
  );
// These images stay bundled in the app; keep readable copies here as a complete owned archive.
let bundledImages = 0;
const bundledInventory: Array<{
  path: string;
  sha256: string;
  bytes: number;
  source: string;
}> = [];
async function copyBundledImages(
  directory: string,
  relative = "",
): Promise<void> {
  for (const item of await fs.readdir(directory, { withFileTypes: true })) {
    const path = relative ? `${relative}/${item.name}` : item.name;
    if (item.isDirectory()) {
      await copyBundledImages(join(directory, item.name), path);
      continue;
    }
    if (!/\.(png|webp)$/i.test(item.name)) continue;
    const bytes = await fs.readFile(join(directory, item.name));
    if (
      item.name.endsWith(".png")
        ? !validArtworkPng(bytes)
        : bytes.toString("ascii", 0, 4) !== "RIFF" ||
          bytes.toString("ascii", 8, 12) !== "WEBP"
    )
      throw new Error(`Invalid bundled app image ${path}`);
    const destination = join(store, "app-assets", path);
    await fs.mkdir(dirname(destination), { recursive: true });
    await fs.writeFile(destination, bytes);
    bundledInventory.push({
      path,
      sha256: sha256(bytes),
      bytes: bytes.length,
      source: `src/renderer/src/assets/${path}`,
    });
    bundledImages++;
  }
}
await copyBundledImages(join(appRoot, "src/renderer/src/assets"));
await fs.writeFile(
  join(store, "app-assets", "inventory.json"),
  JSON.stringify(
    bundledInventory.sort((a, b) => (a.path < b.path ? -1 : 1)),
    null,
    2,
  ) + "\n",
);
counts.set("app-assets", bundledImages);
// Remove only formerly generated images. Old immutable snapshots remain usable.
const kept = new Set(
  Object.values(assets).map((entry) => entry.path.toLowerCase()),
);
let removed = 0;
for (const entry of Object.values(previous?.assets ?? {})) {
  if (kept.has(entry.path.toLowerCase())) continue;
  const target = resolve(store, entry.path);
  if (
    !target.startsWith(store + (process.platform === "win32" ? "\\" : "/")) ||
    !/^(operators|skins|other-art|integrated-strategies|ui|account-avatars)\//.test(
      entry.path,
    )
  )
    throw new Error("Unsafe generated-image cleanup");
  await fs.rm(target, { force: true });
  removed++;
}
const browse = [
  "# Browse the artwork",
  "",
  "Operator folders use in-game names. Defaults use e0/e1/e2; skins use lowercase names with underscores. A second declared art ends in #2.",
  "",
  "| Collection | Image references |",
  "| --- | ---: |",
  ...[...counts]
    .sort()
    .map(
      ([folder, count]) =>
        "| [" + folder + "](" + folder + "/) | " + count + " |",
    ),
  "",
  "## Operators",
  "",
  "| Operator | Images |",
  "| --- | ---: |",
];
for (const op of [...operators.values()].sort((a, b) =>
  a.name.localeCompare(b.name),
)) {
  const folder = "operators/" + operatorFolder(op.id);
  const entries = new Set(
    Object.values(assets)
      .filter((entry) => entry.path.startsWith(folder + "/"))
      .map((entry) => entry.path),
  );
  if (entries.size)
    browse.push(
      "| [" +
        op.name +
        "](" +
        encodePath(folder) +
        "/) | " +
        entries.size +
        " |",
    );
}
await fs.writeFile(join(store, "BROWSE.md"), browse.join("\n") + "\n");
const report = {
  manifestId,
  images: Object.keys(assets).length,
  downloaded,
  reused,
  removed,
  unavailable: missing,
};
await fs.mkdir(join(appRoot, ".tmp/artwork-mirror"), { recursive: true });
await fs.writeFile(
  join(appRoot, ".tmp/artwork-mirror/import-report.json"),
  JSON.stringify(report, null, 2),
);
console.log(JSON.stringify(report, null, 2));
