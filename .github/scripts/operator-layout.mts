type Art = {
  id: string;
  avatarId?: string;
  portraitId: string;
  phase?: number;
};
type Skin = Art & { names: Record<string, string>; isDefault?: boolean };
export type Operator = {
  id: string;
  name: string;
  defaultArts?: Art[];
  skins?: Skin[];
};
type RawSkin = { spPortraitId?: string; spAvatarId?: string };

export function operatorName(name: string): string {
  // Keep source names readable. Reject unsafe names rather than silently renaming operators.
  if (
    !name ||
    /[<>:"/\\|?*\x00-\x1f]/.test(name) ||
    /[. ]$/.test(name) ||
    name === "." ||
    name === ".."
  )
    throw new Error(`Unsafe operator folder: ${name}`);
  return name;
}
export function skinName(name: string): string {
  const result = name
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, "_")
    .replace(/^_+|_+$/g, "");
  if (!result) throw new Error(`Empty skin filename: ${name}`);
  return result;
}
export function operatorLayout(
  operators: Operator[],
  rawSkins: Record<string, RawSkin>,
  baseAvatar: (id: string) => string,
) {
  const paths = new Map<string, string>();
  const required = new Set<string>();
  const variants: Record<string, string[]> = {};
  const folders = new Set<string>();
  const add = (
    kind: string,
    id: string | undefined,
    folder: string,
    label: string,
    mandatory = true,
  ) => {
    if (!id) return;
    if (!/^[a-z0-9_@#+-]+$/i.test(id))
      throw new Error(`Unsafe source image ID: ${id}`);
    const key = `${kind}/${id}.png`,
      path = `operators/${folder}/${kind}_${label}.png`;
    if (paths.has(key) && paths.get(key) !== path)
      throw new Error(`Conflicting appearance: ${key}`);
    paths.set(key, path);
    if (mandatory) required.add(key);
  };
  for (const op of operators) {
    const folder = operatorName(op.name);
    if (folders.has(folder.toLowerCase()))
      throw new Error(`Duplicate operator name: ${folder}`);
    folders.add(folder.toLowerCase());
    const arts = op.defaultArts ?? [];
    const phase = (art: Art) => art.phase ?? (/#2$/.test(art.id) ? 2 : 0);
    for (const art of arts) {
      const label = `e${phase(art)}`;
      add("avatar", art.avatarId, folder, label);
      add("portrait", art.portraitId, folder, label);
    }
    // Existing app requests use legacy aliases for shared E0/E1 art.
    const initial = arts[0],
      baseId = baseAvatar(op.id).replace(/\.png$/, "");
    if (!paths.has(`avatar/${baseId}.png`))
      add("avatar", baseId, folder, `e${initial ? phase(initial) : 0}`);
    for (const n of [1, 2]) {
      const key = `portrait/${op.id}_${n}.png`;
      if (!paths.has(key))
        add("portrait", `${op.id}_${n}`, folder, `e${n === 1 ? 0 : 2}`, false);
    }
    const names = new Set<string>();
    for (const skin of op.skins ?? []) {
      if (skin.isDefault) continue; // Already mapped through defaultArts.
      const name = skinName(
        skin.names.en ?? Object.values(skin.names)[0] ?? skin.id,
      );
      if (names.has(name))
        throw new Error(`Duplicate skin name for ${folder}: ${name}`);
      names.add(name);
      add("portrait", skin.portraitId, folder, name);
      add("avatar", skin.avatarId, folder, name);
      const raw = rawSkins[skin.id];
      for (const [kind, base, extra] of [
        ["portrait", skin.portraitId, raw?.spPortraitId],
        ["avatar", skin.avatarId, raw?.spAvatarId],
      ]) {
        if (!base || !extra || base === extra) continue;
        add(kind!, extra, folder, `${name}#2`);
        variants[`${kind}/${base}.png`] = [`${kind}/${extra}.png`];
      }
    }
  }
  return { paths, variants, required };
}
