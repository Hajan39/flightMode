/**
 * Currency name in the app language where the JS engine knows it (browsers);
 * Hermes has no `Intl.DisplayNames`, so native builds show the English name.
 */
export function getCurrencyNames(language: string): {
  of: (code: string, nameEn: string) => string;
} {
  let names: Intl.DisplayNames | null = null;
  try {
    names = new Intl.DisplayNames([language], { type: "currency" });
  } catch {
    // Not supported here — English names below.
  }
  return {
    of: (code, nameEn) => {
      let name: string | undefined;
      try {
        name = names?.of(code);
      } catch {
        // Unknown or malformed code.
      }
      if (!name || name === code) {
        return nameEn;
      }
      return name.charAt(0).toLocaleUpperCase(language) + name.slice(1);
    },
  };
}
