import { getCurrencyNames } from "@/utils/currencyName";
import { matchesSearch } from "@/utils/searchText";

describe("select search", () => {
  it("ignores case and accents and searches every text", () => {
    expect(matchesSearch("ceska", "Česká koruna", undefined, "CZK")).toBe(true);
    expect(matchesSearch("czk", "Česká koruna", undefined, "CZK")).toBe(true);
    expect(matchesSearch("Řím", "Rim")).toBe(true);
    expect(matchesSearch("yen", "Česká koruna", "CZK")).toBe(false);
  });

  it("shows everything for an empty query", () => {
    expect(matchesSearch("  ", "Euro")).toBe(true);
  });
});

describe("currency names", () => {
  it("uses the app language and falls back to English", () => {
    const names = getCurrencyNames("cs");
    expect(names.of("CZK", "Czech Koruna")).toBe("Česká koruna");
    expect(names.of("QQQ", "Test Money")).toBe("Test Money");
    expect(names.of("not-a-code", "Test Money")).toBe("Test Money");
  });

  it("works on engines without Intl.DisplayNames", () => {
    const original = Intl.DisplayNames;
    Object.defineProperty(Intl, "DisplayNames", {
      configurable: true,
      value: undefined,
    });
    expect(getCurrencyNames("cs").of("CZK", "Czech Koruna")).toBe(
      "Czech Koruna"
    );
    Object.defineProperty(Intl, "DisplayNames", {
      configurable: true,
      value: original,
      writable: true,
    });
  });
});
