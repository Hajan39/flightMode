import { flightStatusSearchUrl } from "@/utils/flightStatusLink";

describe("flightStatusSearchUrl", () => {
  it("builds a Google search for a normalized flight number", () => {
    expect(flightStatusSearchUrl("lh 1234")).toBe(
      "https://www.google.com/search?q=LH1234"
    );
    expect(flightStatusSearchUrl("OK-123")).toBe(
      "https://www.google.com/search?q=OK123"
    );
    expect(flightStatusSearchUrl("U2 8123")).toBe(
      "https://www.google.com/search?q=U28123"
    );
  });

  it("hides the link for missing or free-form text", () => {
    expect(flightStatusSearchUrl(undefined)).toBeNull();
    expect(flightStatusSearchUrl("")).toBeNull();
    expect(flightStatusSearchUrl("my flight to Rome")).toBeNull();
    expect(flightStatusSearchUrl("LH1234?x=<script>")).toBeNull();
  });
});
