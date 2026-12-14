/**
 * The metro station Jiřího z Poděbrad (line A), the landmark of the bakery's address. Wikipedia gives
 * 50°4′40″N 14°26′59″E, which is 50.0778, 14.4497 in decimal degrees.
 */
const STATION = { name: "Metro Jiřího z Poděbrad", lat: 50.0778, lng: 14.4497 };

const COORDINATES = `${STATION.lat},${STATION.lng}`;
const LABEL = encodeURIComponent(STATION.name);

/** Google Maps in a browser tab: what the server renders, and what every browser without a maps app gets. */
export const GOOGLE_MAP_URL = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${STATION.name}, Praha`)}`;

/**
 * Where the address in the header leads, by the browser's user agent: Android opens its maps app with a `geo:` link,
 * iPhone and iPad open Apple Maps, anything else Google Maps. An iPad in desktop mode says "Macintosh", but a Mac
 * has no touch screen.
 */
export function mapLink(userAgent: string, maxTouchPoints = 0): string {
  if (/Android/i.test(userAgent)) return `geo:${COORDINATES}?q=${COORDINATES}(${LABEL})`;
  const iOS = /iPhone|iPad|iPod/.test(userAgent) || (/Macintosh/.test(userAgent) && maxTouchPoints > 1);
  if (iOS) return `https://maps.apple.com/?q=${LABEL}&ll=${COORDINATES}`;
  return GOOGLE_MAP_URL;
}
