import { resolve, join } from "node:path";
import { pathToFileURL } from "node:url";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { spawnSync } from "node:child_process";

const root = resolve(process.argv[2] ?? ".tmp/application");
const output = join(root, ".tmp/artwork-mirror");
await mkdir(output, { recursive: true });
const baseline = join(output, "previous-inputs.json");
const { bundleSelectedData } = await import(
  pathToFileURL(join(root, "scripts/lib/dataPackageBundling.ts")).href
);
await bundleSelectedData(root, { producerSnapshotPath: baseline });
// Build with the released main producer. This is read-only preparation: no app refs or metadata channels move.
// Use fresh validated metadata before selecting images, so a newly released skin is not delayed a day.
const prepared = join(output, "prepared-" + Date.now());
const result = spawnSync(
  process.execPath,
  [
    "--experimental-transform-types",
    join(root, "scripts/build-data-package.mts"),
    "--online",
    "--previous-snapshot",
    baseline,
    "--output",
    prepared,
  ],
  { cwd: root, stdio: "inherit", windowsHide: true },
);
if (result.error) throw result.error;
if (result.status !== 0)
  throw new Error("Fresh metadata validation failed; no artwork publication");
const dataset = await readFile(
  join(prepared, "package/operators.json"),
  "utf8",
);
await writeFile(join(output, "operators.json"), dataset);
