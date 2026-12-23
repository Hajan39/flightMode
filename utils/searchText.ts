const DIACRITICS = /[\u0300-\u036f]/g;

const normalize = (text: string) =>
  text.normalize("NFD").replace(DIACRITICS, "").toLowerCase().trim();

/** True when any text contains the query; case and accents are ignored. */
export function matchesSearch(
  query: string,
  ...texts: (string | undefined)[]
): boolean {
  const q = normalize(query);
  return q === "" || texts.some((text) => text && normalize(text).includes(q));
}
