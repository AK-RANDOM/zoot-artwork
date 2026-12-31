import { test, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import {
  dispatcherSources,
  temporaryRecruitIds,
} from "./dispatcher-sources.mts";

const legacy = [
  "artworkDownload.ts",
  "isOpeningCatalog.json",
  "isOpeningTemporaryOperators.ts",
  "dataPackagePin.ts",
  "operatorAvatar.ts",
  "operatorAssets.ts",
];
const current = [
  "artwork/artworkDownload.ts",
  "is-starter/isStarterCatalog.json",
  "is-starter/isStarterTemporaryOperators.ts",
  "data-package/dataPackagePin.ts",
  "artwork/operatorAvatar.ts",
  "operators/operatorAssets.ts",
];

function fixture(t: TestContext, files: string[]) {
  const root = mkdtempSync(join(tmpdir(), "dispatcher-sources-"));
  t.after(() => rmSync(root, { force: true, recursive: true }));
  const paths = files.map((file) => join(root, "src/shared", file));
  for (const path of paths) {
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, "");
  }
  return { root, paths };
}

test("released flat layout remains usable", (t) => {
  const { root, paths } = fixture(t, legacy);
  assert.deepEqual(Object.values(dispatcherSources(root)), paths);
});

test("grouped layout wins even with old files present", (t) => {
  const { root, paths } = fixture(t, [...current, ...legacy]);
  assert.deepEqual(Object.values(dispatcherSources(root)), paths.slice(0, 6));
});

test("partial migration fails before import instead of mixing sources", (t) => {
  const { root } = fixture(t, [...current.slice(0, -1), ...legacy]);
  assert.throws(() => dispatcherSources(root), /operatorAssets\.ts/);
});

test("only reserve operators are mirrored and broken registries fail closed", () => {
  const reserve = "  ['char_504_rguard', 'Reserve', 3],\r\n";
  const elite = "  ['char_508_aguard', 'Sharp', 5],\r\n";
  assert.deepEqual(temporaryRecruitIds(reserve + elite), ["char_504_rguard"]);
  assert.throws(() => temporaryRecruitIds(elite), /Missing/);
  assert.throws(() => temporaryRecruitIds(reserve + reserve), /duplicate/);
});
