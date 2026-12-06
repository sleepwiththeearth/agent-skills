// Current geomagnetic activity: the planetary Kp index from NOAA's Space Weather Prediction Center.
// Public US government data, no key. Fetched politely: one request per 15 minutes per cache
// (Cloudflare's edge cache when present, plus this isolate's memory), a 5 second timeout, and
// the last good reading (up to 24 hours old) when the feed cannot be reached.

export const KP_URL = "https://services.swpc.noaa.gov/products/noaa-planetary-k-index.json";
export const KP_SOURCE = "NOAA Space Weather Prediction Center, planetary K-index";
export const KP_SOURCE_URL = "https://www.swpc.noaa.gov/products/planetary-k-index";
const FRESH_MS = 15 * 60 * 1000;
const STALE_LIMIT_MS = 24 * 60 * 60 * 1000;
const TIMEOUT_MS = 5000;
const USER_AGENT = "sleepwiththeearth-mcp/0.1 (+https://sleepwiththeearth.com/mcp)";

export interface KpReading {
  kp: number;
  observedAt: string; // ISO UTC, start of the 3-hour period
  level: string; // quiet, unsettled, active, or storm with NOAA's G scale
  stale: boolean; // true when NOAA could not be reached and an older reading is used
  fetchedAt: string;
  source: string;
  sourceUrl: string;
}

export type KpResult = { ok: true; reading: KpReading } | { ok: false; reason: string };

export function kpLevel(kp: number): string {
  if (kp >= 9) return "extreme geomagnetic storm (NOAA G5)";
  if (kp >= 8) return "severe geomagnetic storm (NOAA G4)";
  if (kp >= 7) return "strong geomagnetic storm (NOAA G3)";
  if (kp >= 6) return "moderate geomagnetic storm (NOAA G2)";
  if (kp >= 5) return "minor geomagnetic storm (NOAA G1)";
  if (kp >= 4) return "active";
  if (kp >= 3) return "unsettled";
  return "quiet";
}

/** Latest reading from either shape NOAA has served: an array of objects, or rows with a header row. */
export function parseKp(data: unknown): { kp: number; observedAt: string } | null {
  if (!Array.isArray(data) || data.length === 0) return null;
  const rows: { time: string; kp: number }[] = [];
  for (const row of data) {
    if (row && typeof row === "object" && !Array.isArray(row)) {
      const r = row as Record<string, unknown>;
      const kp = Number(r.Kp ?? r.kp ?? r.estimated_kp);
      const time = String(r.time_tag ?? "");
      if (time && Number.isFinite(kp)) rows.push({ time, kp });
    } else if (Array.isArray(row) && row.length >= 2 && row[0] !== "time_tag") {
      const kp = Number(row[1]);
      if (Number.isFinite(kp)) rows.push({ time: String(row[0]), kp });
    }
  }
  if (rows.length === 0) return null;
  const last = rows[rows.length - 1];
  if (last.kp < 0 || last.kp > 9) return null;
  const iso = last.time.includes("T") ? last.time : last.time.replace(" ", "T");
  return { kp: Math.round(last.kp * 100) / 100, observedAt: iso.replace(/\.\d+$/, "").replace(/Z?$/, "Z") };
}

interface Cached { kp: number; observedAt: string; fetchedAt: number }
let memory: Cached | null = null;

/** For tests. */
export function resetKpCache(): void {
  memory = null;
}

type Fetcher = (input: string, init?: RequestInit) => Promise<Response>;

interface EdgeCache {
  match(req: Request): Promise<Response | undefined>;
  put(req: Request, res: Response): Promise<void>;
}

function edgeCache(): EdgeCache | null {
  const c = (globalThis as { caches?: { default?: EdgeCache } }).caches;
  return c?.default ?? null;
}

function toResult(c: Cached, stale: boolean): KpResult {
  return {
    ok: true,
    reading: {
      kp: c.kp,
      observedAt: c.observedAt,
      level: kpLevel(c.kp),
      stale,
      fetchedAt: new Date(c.fetchedAt).toISOString(),
      source: KP_SOURCE,
      sourceUrl: KP_SOURCE_URL,
    },
  };
}

export async function currentKp(now = Date.now(), fetcher: Fetcher = (u, i) => fetch(u, i)): Promise<KpResult> {
  if (memory && now - memory.fetchedAt < FRESH_MS) return toResult(memory, false);

  const cache = edgeCache();
  const cacheKey = new Request(KP_URL);
  if (cache) {
    try {
      const hit = await cache.match(cacheKey);
      if (hit) {
        const fetchedAt = Number(hit.headers.get("x-fetched-at")) || now;
        const parsed = parseKp(await hit.json());
        if (parsed && now - fetchedAt < FRESH_MS) {
          memory = { ...parsed, fetchedAt };
          return toResult(memory, false);
        }
      }
    } catch {
      // The edge cache is an optimisation only.
    }
  }

  try {
    const res = await fetcher(KP_URL, {
      headers: { Accept: "application/json", "User-Agent": USER_AGENT },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const body = await res.text();
    const parsed = parseKp(JSON.parse(body));
    if (!parsed) throw new Error("unexpected format");
    memory = { ...parsed, fetchedAt: now };
    if (cache) {
      try {
        await cache.put(
          cacheKey,
          new Response(body, {
            headers: {
              "Content-Type": "application/json",
              "Cache-Control": `public, max-age=${STALE_LIMIT_MS / 1000}`,
              "x-fetched-at": String(now),
            },
          }),
        );
      } catch {
        // ignore
      }
    }
    return toResult(memory, false);
  } catch (err) {
    if (memory && now - memory.fetchedAt < STALE_LIMIT_MS) return toResult(memory, true);
    if (cache) {
      try {
        const hit = await cache.match(cacheKey);
        const fetchedAt = Number(hit?.headers.get("x-fetched-at"));
        const parsed = hit ? parseKp(await hit.json()) : null;
        if (parsed && now - fetchedAt < STALE_LIMIT_MS) {
          memory = { ...parsed, fetchedAt };
          return toResult(memory, true);
        }
      } catch {
        // fall through
      }
    }
    return { ok: false, reason: `NOAA's planetary K-index feed could not be reached (${(err as Error).message}).` };
  }
}
