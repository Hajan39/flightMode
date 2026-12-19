import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { sha256Hex, utf8Bytes } from "@/utils/sha256";

const nodeSha = (text: string) =>
  createHash("sha256").update(text).digest("hex");

describe("sha256Hex", () => {
  it("matches the standard test vectors", () => {
    expect(sha256Hex("")).toBe(
      "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"
    );
    expect(sha256Hex("abc")).toBe(
      "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"
    );
  });

  it("matches Node's crypto for every padding length and for non-ASCII text", () => {
    for (let n = 0; n <= 200; n += 1) {
      const text = "x".repeat(n);
      expect(sha256Hex(text)).toBe(nodeSha(text));
    }
    for (const text of [
      "Příliš žluťoučký kůň úpěl ďábelské ódy",
      "日本語のテキスト、한국어, हिन्दी, 中文",
      "emoji ✈️🌍🧳 and surrogate pairs 𝄞",
    ]) {
      expect(sha256Hex(text)).toBe(nodeSha(text));
      expect([...utf8Bytes(text)]).toEqual([...Buffer.from(text, "utf8")]);
    }
  });

  it("verifies every published quiz pack against its index hash", () => {
    const root = join(process.cwd(), "content", "quiz");
    let checked = 0;
    const languages = readdirSync(root, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name);
    expect(languages).toHaveLength(12);
    for (const lang of languages) {
      const index = JSON.parse(
        readFileSync(join(root, lang, "index.json"), "utf8")
      ) as { packs: { file: string; sha256: string }[] };
      for (const pack of index.packs) {
        const text = readFileSync(join(root, lang, pack.file), "utf8");
        expect(sha256Hex(text)).toBe(pack.sha256);
        checked += 1;
      }
    }
    expect(checked).toBeGreaterThan(0);
  });
});
