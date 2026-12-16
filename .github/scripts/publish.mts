import { existsSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { readFile, writeFile } from "node:fs/promises";

const git = (args: string[]) =>
  execFileSync("git", ["-c", "core.quotepath=false", ...args], { encoding: "utf8", windowsHide: true }).trim();
const paths = [
  "operators",
  "skins",
  "integrated-strategies",
  "account-avatars",
  "app-assets",
  "ui",
  "other-art",
  "BROWSE.md",
  "manifest.json",
];
git([
  "add",
  "--all",
  "--",
  ...paths.filter((path) => existsSync(path) || git(["ls-files", "--", path])),
]);
const changed = git(["diff", "--cached", "--name-only"])
  .split("\n")
  .filter(Boolean);
if (
  changed.some(
    (path) =>
      !paths.some(
        (allowed) => path === allowed || path.startsWith(allowed + "/"),
      ),
  )
)
  throw new Error("Unexpected staged source changes");
if (changed.length)
  git(["commit", "--quiet", "-m", "Refresh validated app artwork"]);
const manifest = JSON.parse(await readFile("manifest.json", "utf8"));
let current: { manifestId?: string } = {};
try {
  current = JSON.parse(await readFile("current.json", "utf8"));
} catch {
  /* initial publication */
}
if (current.manifestId !== manifest.manifestId) {
  const pointer = {
    schemaVersion: 1,
    revision: git(["rev-parse", "HEAD"]),
    manifestId: manifest.manifestId,
    publishedAt: manifest.publishedAt,
  };
  await writeFile("current.json", JSON.stringify(pointer, null, 2) + "\n");
  git(["add", "--", "current.json"]);
  git(["commit", "--quiet", "-m", "Select validated artwork snapshot"]);
}
git(["push", "origin", "HEAD:main"]);

