export interface GeocodeResult {
  label: string;
  lat: number;
  lng: number;
}

interface NominatimItem {
  display_name: string;
  lat: string;
  lon: string;
}

const NOMINATIM_URL = "https://nominatim.openstreetmap.org/search";

export const PRESETS: Array<{ label: string; lat: number; lng: number; zoom: number }> = [
  { label: "Manhattan, NY", lat: 40.758, lng: -73.985, zoom: 15 },
  { label: "Jakarta, ID", lat: -6.2088, lng: 106.8456, zoom: 14 },
  { label: "Copenhagen, DK", lat: 55.6761, lng: 12.5683, zoom: 14 },
  { label: "Lagos, NG", lat: 6.5244, lng: 3.3792, zoom: 14 },
  { label: "Phoenix, AZ", lat: 33.4484, lng: -112.074, zoom: 14 },
];

/**
 * Free-text location search against OpenStreetMap Nominatim. No API key.
 *
 * Call it only when someone submits a search. The usage policy forbids
 * search-as-you-type and allows one request a second across every visitor:
 * https://operations.osmfoundation.org/policies/nominatim/
 *
 * Never throws: geocoding is a convenience over the map, and a failure here
 * must not block panning and zooming by hand. Callers get an empty array.
 */
export async function searchLocations(
  query: string,
  signal?: AbortSignal
): Promise<GeocodeResult[]> {
  return (await lookupLocations(query, signal)).results;
}

export interface LocationLookup {
  status: "ready" | "unavailable";
  results: GeocodeResult[];
}

/**
 * Answers already given, until the page closes. Nominatim may block a client
 * that repeats a query. Held in memory only: a search can be a client's address.
 */
const answered = new Map<string, LocationLookup>();
export const forgetLookups = () => answered.clear();

/** Preserve service failures so the UI can offer recovery instead of "no matches". */
export async function lookupLocations(query: string, signal?: AbortSignal, countryCodes?: string): Promise<LocationLookup> {
  const trimmed = query.trim();
  if (!trimmed) return { status: "ready", results: [] };

  const url = `${NOMINATIM_URL}?q=${encodeURIComponent(trimmed)}&format=json&limit=5${countryCodes ? `&countrycodes=${countryCodes}` : ""}`;
  const key = `${countryCodes ?? ""} ${trimmed.toLowerCase()}`;
  const known = answered.get(key);
  if (known) return known;

  try {
    const res = await fetch(url, { signal });
    if (!res.ok) return { status: "unavailable", results: [] };
    const items = (await res.json()) as NominatimItem[];
    const results = items
      // Nominatim returns coordinates as strings. A malformed entry yields NaN,
      // and Number("") coerces an empty string to 0 -- a deceptively
      // "in-range" point -- either of which would fly the map to a broken
      // location. Require a non-blank, finite, in-range point before mapping.
      .filter(
        (item) =>
          item.lat.trim() !== "" &&
          item.lon.trim() !== "" &&
          Number.isFinite(Number(item.lat)) &&
          Number.isFinite(Number(item.lon)) &&
          Math.abs(Number(item.lat)) <= 90 &&
          Math.abs(Number(item.lon)) <= 180
      )
      .map((item) => ({
        label: item.display_name,
        lat: Number(item.lat),
        lng: Number(item.lon),
      }));
    const answer: LocationLookup = { status: "ready", results };
    answered.set(key, answer);
    return answer;
  } catch {
    return { status: "unavailable", results: [] };
  }
}

/** A name for a page from a full address: "H-E-B, 2701, East 7th Street, Holly, …" to "H-E-B, 2701 East 7th Street". */
export function shortPlace(label: string): string {
  return label
    .split(", ")
    .reduce<string[]>((parts, part) => {
      const last = parts[parts.length - 1];
      return last && /^\d[\w-]*$/.test(last) ? [...parts.slice(0, -1), `${last} ${part}`] : [...parts, part];
    }, [])
    .slice(0, 2)
    .join(", ");
}
