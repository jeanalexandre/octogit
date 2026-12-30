import { describe, expect, it } from "vitest";
import { withEmoji } from "./gitmoji";

/** Codes de la liste officielle gitmoji. */
const OFFICIAL = `
  :art: :zap: :fire: :bug: :ambulance: :sparkles: :memo: :rocket: :lipstick: :tada:
  :white_check_mark: :lock: :closed_lock_with_key: :bookmark: :rotating_light:
  :construction: :green_heart: :arrow_down: :arrow_up: :pushpin: :construction_worker:
  :chart_with_upwards_trend: :recycle: :heavy_plus_sign: :heavy_minus_sign: :wrench:
  :hammer: :globe_with_meridians: :pencil2: :poop: :rewind: :twisted_rightwards_arrows:
  :package: :alien: :truck: :page_facing_up: :boom: :bento: :wheelchair: :bulb: :beers:
  :speech_balloon: :card_file_box: :loud_sound: :mute: :busts_in_silhouette:
  :children_crossing: :building_construction: :iphone: :clown_face: :egg: :see_no_evil:
  :camera_flash: :alembic: :mag: :label: :seedling: :triangular_flag_on_post: :goal_net:
  :dizzy: :wastebasket: :passport_control: :adhesive_bandage: :monocle_face: :coffin:
  :test_tube: :necktie: :stethoscope: :bricks: :technologist: :money_with_wings: :thread:
  :safety_vest: :airplane: :t-rex:
`
  .trim()
  .split(/\s+/);

describe("withEmoji", () => {
  it("explorer-l-historique CA-70: a code becomes its emoji, wherever it stands", () => {
    expect(withEmoji(":bug: fix the token check")).toBe("🐛 fix the token check");
    expect(withEmoji("fix (:bug:), then :sparkles:")).toBe("fix (🐛), then ✨");
    expect(withEmoji("Title\n\n:bug: one\n:bug: two\n")).toBe("Title\n\n🐛 one\n🐛 two\n");
    expect(withEmoji(":bug:fix")).toBe("🐛fix");
  });

  it("explorer-l-historique CA-71: every code of the official list is converted, :t-rex: included", () => {
    expect(OFFICIAL).toHaveLength(75);
    for (const code of OFFICIAL) expect(withEmoji(`${code} x`)).toMatch(/^\p{Emoji}[^:]* x$/u);
    expect(withEmoji(":t-rex: keep")).toBe("🦖 keep");
  });

  it.each([
    [":unknown: x"],
    [":BUG: x"],
    ["std::fire::x"],
    ["`:bug:`"],
    ["`:bug: x"],
    [":bug:` x"],
    ["a:bug: x"],
    ["é:bug: x"],
    ["1:bug: x"],
    ["::bug: x"],
    [":bug:: x"],
    [":bug::fire:"],
    ["🐛 fix"],
    ["at 10:30:15"],
    [""],
  ])("explorer-l-historique CA-71: « %s » is unchanged", (text) => {
    expect(withEmoji(text)).toBe(text);
  });

  it("explorer-l-historique CA-71: a code outside the list does not hide the next one", () => {
    expect(withEmoji(":unknown: :bug: x")).toBe(":unknown: 🐛 x");
    expect(withEmoji("🐛:bug: :fire: x")).toBe("🐛🐛 🔥 x");
  });
});
