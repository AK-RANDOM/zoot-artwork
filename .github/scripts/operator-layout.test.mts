import { test } from "node:test";
import assert from "node:assert/strict";
import { operatorLayout, operatorName, skinName } from "./operator-layout.mts";

test("readable names, default phases, skins and only explicitly declared second art", () => {
  const layout = operatorLayout(
    [
      {
        id: "char_test",
        name: "Kal'tsit Esperanta",
        defaultArts: [
          {
            id: "char_test#1",
            avatarId: "char_test",
            portraitId: "char_test_1",
            phase: 0,
          },
          {
            id: "char_test#2",
            avatarId: "char_test_2",
            portraitId: "char_test_2",
            phase: 2,
          },
        ],
        skins: [
          {
            id: "char_test@skin#1",
            avatarId: "char_test_skin#1",
            portraitId: "char_test_skin#1",
            names: { en: "The Legend Seeker" },
          },
        ],
      },
    ],
    {
      "char_test@skin#1": {
        spPortraitId: "sp_char_test_skin#1",
        spAvatarId: "sp_char_test_skin#1",
      },
      "npc@skin#1": { spPortraitId: "npc_image" },
    },
    (id) => id + ".png",
  );
  assert.equal(
    layout.paths.get("portrait/char_test_1.png"),
    "operators/Kal'tsit Esperanta/portrait_e0.png",
  );
  assert.equal(
    layout.paths.get("avatar/char_test_2.png"),
    "operators/Kal'tsit Esperanta/avatar_e2.png",
  );
  assert.equal(
    layout.paths.get("portrait/sp_char_test_skin#1.png"),
    "operators/Kal'tsit Esperanta/portrait_the_legend_seeker#2.png",
  );
  assert.deepEqual(layout.variants["portrait/char_test_skin#1.png"], [
    "portrait/sp_char_test_skin#1.png",
  ]);
  assert.ok(![...layout.paths.keys()].some((key) => key.includes("npc")));
  assert.equal(
    skinName("In A Myriad of Universes"),
    "in_a_myriad_of_universes",
  );
  assert.equal(skinName("触及星辰"), "触及星辰");
});
test("guards folder traversal and preserves punctuation", () => {
  assert.equal(operatorName("Amiya (Guard)"), "Amiya (Guard)");
  assert.throws(() => operatorName("../NPC"));
  assert.throws(() => operatorName("Unsafe\\Path"));
});
