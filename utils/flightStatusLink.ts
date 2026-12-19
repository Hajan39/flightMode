import { normalizeFlightNumberInput } from "@/utils/flightLookup";

/**
 * Google web search for a flight number ("LH1234"). Google shows its own
 * live flight-status card for such queries; we only open the user's browser —
 * there is no public Google flight API and the app never scrapes it.
 *
 * Returns null when the stored text is not a valid IATA/ICAO flight number,
 * so the button is hidden instead of searching for free-form text.
 */
export function flightStatusSearchUrl(
  flightNumber: string | undefined
): string | null {
  if (!flightNumber) {
    return null;
  }
  const normalized = normalizeFlightNumberInput(flightNumber);
  if (!normalized) {
    return null;
  }
  return `https://www.google.com/search?q=${encodeURIComponent(normalized)}`;
}
