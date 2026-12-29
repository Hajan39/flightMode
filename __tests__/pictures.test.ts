import { pictureOf, splitPictures } from "@/components/PictureText";
import { PICTURES } from "@/constants/Pictures";
import { destinations } from "@/data/destinations";
import { FACES } from "@/games/mahjong/logic";
import { createDeck } from "@/games/memory/logic";
import { translations } from "@/i18n/translations";

/** Shapes every system font draws as plain text. */
const PLAIN = /[★✕✓✗©®™↔↗↘▸▶◀]/gu;
const EMOJI = /\p{Extended_Pictographic}/u;

/** What stays emoji after the known pictures are taken out. */
function leftover(text: string): string {
  return splitPictures(text)
    .filter((_, i) => i % 2 === 0)
    .join("")
    .replace(PLAIN, "");
}

describe("pictures instead of emoji", () => {
  it.each(Object.entries(translations))(
    "%s texts have an icon for every emoji",
    (_, texts) => {
      const missing = Object.entries(texts).filter(([, text]) =>
        EMOJI.test(leftover(String(text)))
      );
      expect(missing).toEqual([]);
    }
  );

  it("destinations have an icon", () => {
    expect(destinations.filter((d) => !pictureOf(d.emoji))).toEqual([]);
  });

  // Two tiles that look the same would make these games unfair.
  it.each([
    ["mahjong", FACES.map((f) => f.emoji)],
    ["memory", [...new Set(createDeck(12).map((c) => c.emoji))]],
  ])("%s tiles have different icons", (_, tiles) => {
    const icons = tiles.map((tile) => pictureOf(tile)?.[0]);
    expect(icons).not.toContain(undefined);
    expect(new Set(icons).size).toBe(tiles.length);
  });

  it("splits text, the longest picture first, and keeps text symbols", () => {
    expect(splitPictures("a ❤️ 3")).toEqual(["a ", "❤️", " 3"]);
    expect(splitPictures("🧑‍✈️ x")).toEqual(["", "🧑‍✈️", " x"]);
    expect(splitPictures("✈\uFE0E")).toEqual(["✈\uFE0E"]);
    expect(PICTURES["❤"][0]).toBe("heart");
  });
});
