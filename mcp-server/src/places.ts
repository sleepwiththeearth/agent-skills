// Places and time zones. A small built-in table of major cities (no geocoding service),
// plus time zone arithmetic through the runtime's own Intl data.

export interface Place {
  name: string;
  country: string;
  lat: number;
  lon: number;
  timezone: string;
}

// [name, country, latitude, longitude, IANA time zone]
const CITY_ROWS: readonly [string, string, number, number, string][] = [
  ["Melbourne", "Australia", -37.8136, 144.9631, "Australia/Melbourne"],
  ["Sydney", "Australia", -33.8688, 151.2093, "Australia/Sydney"],
  ["Brisbane", "Australia", -27.4698, 153.0251, "Australia/Brisbane"],
  ["Perth", "Australia", -31.9505, 115.8605, "Australia/Perth"],
  ["Adelaide", "Australia", -34.9285, 138.6007, "Australia/Adelaide"],
  ["Hobart", "Australia", -42.8821, 147.3272, "Australia/Hobart"],
  ["Darwin", "Australia", -12.4634, 130.8456, "Australia/Darwin"],
  ["Canberra", "Australia", -35.2809, 149.13, "Australia/Sydney"],
  ["Auckland", "New Zealand", -36.8485, 174.7633, "Pacific/Auckland"],
  ["Wellington", "New Zealand", -41.2865, 174.7762, "Pacific/Auckland"],
  ["Christchurch", "New Zealand", -43.5321, 172.6362, "Pacific/Auckland"],
  ["Singapore", "Singapore", 1.3521, 103.8198, "Asia/Singapore"],
  ["Tokyo", "Japan", 35.6762, 139.6503, "Asia/Tokyo"],
  ["Seoul", "South Korea", 37.5665, 126.978, "Asia/Seoul"],
  ["Beijing", "China", 39.9042, 116.4074, "Asia/Shanghai"],
  ["Shanghai", "China", 31.2304, 121.4737, "Asia/Shanghai"],
  ["Hong Kong", "China", 22.3193, 114.1694, "Asia/Hong_Kong"],
  ["Bangkok", "Thailand", 13.7563, 100.5018, "Asia/Bangkok"],
  ["Jakarta", "Indonesia", -6.2088, 106.8456, "Asia/Jakarta"],
  ["Manila", "Philippines", 14.5995, 120.9842, "Asia/Manila"],
  ["Delhi", "India", 28.6139, 77.209, "Asia/Kolkata"],
  ["Mumbai", "India", 19.076, 72.8777, "Asia/Kolkata"],
  ["Dubai", "United Arab Emirates", 25.2048, 55.2708, "Asia/Dubai"],
  ["Istanbul", "Turkey", 41.0082, 28.9784, "Europe/Istanbul"],
  ["Moscow", "Russia", 55.7558, 37.6173, "Europe/Moscow"],
  ["Murmansk", "Russia", 68.9585, 33.0827, "Europe/Moscow"],
  ["London", "United Kingdom", 51.5074, -0.1278, "Europe/London"],
  ["Edinburgh", "United Kingdom", 55.9533, -3.1883, "Europe/London"],
  ["Dublin", "Ireland", 53.3498, -6.2603, "Europe/Dublin"],
  ["Paris", "France", 48.8566, 2.3522, "Europe/Paris"],
  ["Berlin", "Germany", 52.52, 13.405, "Europe/Berlin"],
  ["Amsterdam", "Netherlands", 52.3676, 4.9041, "Europe/Amsterdam"],
  ["Madrid", "Spain", 40.4168, -3.7038, "Europe/Madrid"],
  ["Rome", "Italy", 41.9028, 12.4964, "Europe/Rome"],
  ["Athens", "Greece", 37.9838, 23.7275, "Europe/Athens"],
  ["Stockholm", "Sweden", 59.3293, 18.0686, "Europe/Stockholm"],
  ["Oslo", "Norway", 59.9139, 10.7522, "Europe/Oslo"],
  ["Tromso", "Norway", 69.6492, 18.9553, "Europe/Oslo"],
  ["Longyearbyen", "Norway", 78.2232, 15.6267, "Arctic/Longyearbyen"],
  ["Helsinki", "Finland", 60.1699, 24.9384, "Europe/Helsinki"],
  ["Reykjavik", "Iceland", 64.1466, -21.9426, "Atlantic/Reykjavik"],
  ["Cairo", "Egypt", 30.0444, 31.2357, "Africa/Cairo"],
  ["Nairobi", "Kenya", -1.2921, 36.8219, "Africa/Nairobi"],
  ["Lagos", "Nigeria", 6.5244, 3.3792, "Africa/Lagos"],
  ["Johannesburg", "South Africa", -26.2041, 28.0473, "Africa/Johannesburg"],
  ["Cape Town", "South Africa", -33.9249, 18.4241, "Africa/Johannesburg"],
  ["New York", "United States", 40.7128, -74.006, "America/New_York"],
  ["Washington", "United States", 38.9072, -77.0369, "America/New_York"],
  ["Boston", "United States", 42.3601, -71.0589, "America/New_York"],
  ["Miami", "United States", 25.7617, -80.1918, "America/New_York"],
  ["Chicago", "United States", 41.8781, -87.6298, "America/Chicago"],
  ["Houston", "United States", 29.7604, -95.3698, "America/Chicago"],
  ["Denver", "United States", 39.7392, -104.9903, "America/Denver"],
  ["Phoenix", "United States", 33.4484, -112.074, "America/Phoenix"],
  ["Los Angeles", "United States", 34.0522, -118.2437, "America/Los_Angeles"],
  ["San Francisco", "United States", 37.7749, -122.4194, "America/Los_Angeles"],
  ["Seattle", "United States", 47.6062, -122.3321, "America/Los_Angeles"],
  ["Anchorage", "United States", 61.2181, -149.9003, "America/Anchorage"],
  ["Fairbanks", "United States", 64.8378, -147.7164, "America/Anchorage"],
  ["Honolulu", "United States", 21.3069, -157.8583, "Pacific/Honolulu"],
  ["Toronto", "Canada", 43.6532, -79.3832, "America/Toronto"],
  ["Montreal", "Canada", 45.5017, -73.5673, "America/Toronto"],
  ["Vancouver", "Canada", 49.2827, -123.1207, "America/Vancouver"],
  ["Mexico City", "Mexico", 19.4326, -99.1332, "America/Mexico_City"],
  ["Bogota", "Colombia", 4.711, -74.0721, "America/Bogota"],
  ["Lima", "Peru", -12.0464, -77.0428, "America/Lima"],
  ["Santiago", "Chile", -33.4489, -70.6693, "America/Santiago"],
  ["Buenos Aires", "Argentina", -34.6037, -58.3816, "America/Argentina/Buenos_Aires"],
  ["Ushuaia", "Argentina", -54.8019, -68.303, "America/Argentina/Ushuaia"],
  ["Sao Paulo", "Brazil", -23.5505, -46.6333, "America/Sao_Paulo"],
  ["Rio de Janeiro", "Brazil", -22.9068, -43.1729, "America/Sao_Paulo"],
];

export const CITIES: readonly Place[] = CITY_ROWS.map(([name, country, lat, lon, timezone]) => ({
  name, country, lat, lon, timezone,
}));

const fold = (s: string) =>
  s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z ]/g, " ").replace(/\s+/g, " ").trim();

/** Find a city by name; "Melbourne", "melbourne, australia" and "Tromsø" all work. */
export function findCity(query: string): Place | undefined {
  const q = fold(query.split(",")[0]);
  const country = query.includes(",") ? fold(query.split(",").slice(1).join(" ")) : "";
  const matches = CITIES.filter((c) => fold(c.name) === q);
  if (matches.length === 0) return undefined;
  if (country) return matches.find((c) => fold(c.country).includes(country)) ?? matches[0];
  return matches[0];
}

export function cityNames(): string {
  return CITIES.map((c) => c.name).join(", ");
}

/** Great-circle distance in km. */
export function distanceKm(aLat: number, aLon: number, bLat: number, bLon: number): number {
  const r = Math.PI / 180;
  const h =
    Math.sin(((bLat - aLat) * r) / 2) ** 2 +
    Math.cos(aLat * r) * Math.cos(bLat * r) * Math.sin(((bLon - aLon) * r) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

export function nearestCity(lat: number, lon: number): { city: Place; km: number } {
  let best = CITIES[0];
  let bestKm = Infinity;
  for (const c of CITIES) {
    const km = distanceKm(lat, lon, c.lat, c.lon);
    if (km < bestKm) { best = c; bestKm = km; }
  }
  return { city: best, km: bestKm };
}

export function isValidTimeZone(tz: string): boolean {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

interface LocalParts { year: number; month: number; day: number; hour: number; minute: number; second: number }

function localParts(t: Date, tz: string): LocalParts {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: tz, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "2-digit",
  }).formatToParts(t);
  const get = (k: string) => Number(parts.find((p) => p.type === k)?.value);
  return { year: get("year"), month: get("month"), day: get("day"), hour: get("hour") % 24, minute: get("minute"), second: get("second") };
}

/** Offset of the zone from UTC at instant t, in minutes (east positive). */
export function offsetMinutes(t: Date, tz: string): number {
  const p = localParts(t, tz);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  return Math.round((asUtc - Math.floor(t.getTime() / 1000) * 1000) / 60000);
}

/** The instant that is the given local wall time in the zone. */
export function zonedTime(date: string, hour: number, tz: string): Date {
  const [y, m, d] = date.split("-").map(Number);
  const wall = Date.UTC(y, m - 1, d, hour);
  let t = wall - offsetMinutes(new Date(wall), tz) * 60000;
  t = wall - offsetMinutes(new Date(t), tz) * 60000; // second pass settles daylight-saving edges
  return new Date(t);
}

/** Today's date (YYYY-MM-DD) in the zone. */
export function localDate(t: Date, tz: string): string {
  const p = localParts(t, tz);
  return `${p.year}-${String(p.month).padStart(2, "0")}-${String(p.day).padStart(2, "0")}`;
}

/** ISO 8601 with the zone's offset, to the minute: 2026-12-06T20:31:00+11:00 */
export function isoLocal(t: Date, tz: string): string {
  const rounded = new Date(Math.round(t.getTime() / 60000) * 60000);
  const p = localParts(rounded, tz);
  const off = offsetMinutes(rounded, tz);
  const sign = off >= 0 ? "+" : "-";
  const a = Math.abs(off);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${p.year}-${pad(p.month)}-${pad(p.day)}T${pad(p.hour)}:${pad(p.minute)}:00${sign}${pad(Math.floor(a / 60))}:${pad(a % 60)}`;
}

/** "20:31" or "05:51 (7 Dec)" when the event falls on a different local date from the night's date. */
export function clockLocal(t: Date, tz: string, nightDate: string): string {
  const rounded = new Date(Math.round(t.getTime() / 60000) * 60000);
  const p = localParts(rounded, tz);
  const hm = `${String(p.hour).padStart(2, "0")}:${String(p.minute).padStart(2, "0")}`;
  const ld = localDate(rounded, tz);
  if (ld === nightDate) return hm;
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  return `${hm} (${p.day} ${months[p.month - 1]})`;
}
