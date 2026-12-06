import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import worker from "../src/index.js";
import { SOUND_GUIDE, SOUND_TOPICS, focusSound, matchTopics } from "../src/content.js";
import { currentKp, kpLevel, parseKp, resetKpCache, KP_URL } from "../src/geomagnetic.js";

const ENDPOINT = "https://mcp.sleepwiththeearth.com/mcp";
const HEADERS = {
  "Content-Type": "application/json",
  Accept: "application/json, text/event-stream",
  "Mcp-Protocol-Version": "2025-06-18",
};

const NOAA_OBJECTS = [
  { time_tag: "2026-12-05T18:00:00", Kp: 1.33, a_running: 5, station_count: 8 },
  { time_tag: "2026-12-05T21:00:00", Kp: 2.67, a_running: 12, station_count: 8 },
];
const NOAA_ROWS = [
  ["time_tag", "Kp", "a_running", "station_count"],
  ["2026-12-05 18:00:00.000", "1.33", "5", "8"],
  ["2026-12-05 21:00:00.000", "5.00", "48", "8"],
];

const ok = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { "Content-Type": "application/json" } });

async function rpc(method: string, params: unknown = {}, id: number | null = 1) {
  const body = id === null ? { jsonrpc: "2.0", method, params } : { jsonrpc: "2.0", id, method, params };
  const res = await worker.fetch(new Request(ENDPOINT, { method: "POST", headers: HEADERS, body: JSON.stringify(body) }));
  const raw = await res.text();
  return { status: res.status, headers: res.headers, json: raw ? JSON.parse(raw) : null };
}

type CallResult = { content: { type: string; text: string }[]; structuredContent?: any; isError?: boolean };
async function call(name: string, args: Record<string, unknown>): Promise<CallResult> {
  const r = await rpc("tools/call", { name, arguments: args });
  expect(r.status).toBe(200);
  return r.json.result as CallResult;
}

// Banned in any reply: dashes as punctuation, promotional links, and health or sleep-result words.
const NO_DASHES = /[—–]|\s--\s/;
const PROMO = /apps\.apple\.com|app store|earth\+|download the app|subscribe|sleepwiththeearth\.com(?!\/mcp)/i;
const BANNED = /\b(heal|healing|heals|cure|cures|repair|detox|treat|treatment|therapy|therapeutic|insomnia|anxiety|cortisol|disease|medical)\b/i;

let fetchMock: ReturnType<typeof vi.fn>;
beforeEach(() => {
  resetKpCache();
  fetchMock = vi.fn(async () => ok(NOAA_OBJECTS));
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

describe("NOAA Kp feed (network mocked)", () => {
  it("parses both shapes NOAA has served", () => {
    expect(parseKp(NOAA_OBJECTS)).toEqual({ kp: 2.67, observedAt: "2026-12-05T21:00:00Z" });
    expect(parseKp(NOAA_ROWS)).toEqual({ kp: 5, observedAt: "2026-12-05T21:00:00Z" });
    expect(parseKp([])).toBeNull();
    expect(parseKp({ nope: 1 })).toBeNull();
    expect(parseKp([{ time_tag: "x", Kp: 42 }])).toBeNull();
  });

  it("levels follow NOAA's G scale", () => {
    expect(kpLevel(1)).toBe("quiet");
    expect(kpLevel(3.33)).toBe("unsettled");
    expect(kpLevel(4)).toBe("active");
    expect(kpLevel(5)).toContain("G1");
    expect(kpLevel(9)).toContain("G5");
  });

  it("fetches once and caches for 15 minutes", async () => {
    const t0 = Date.parse("2026-12-06T00:00:00Z");
    const a = await currentKp(t0);
    const b = await currentKp(t0 + 10 * 60000);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toBe(KP_URL);
    expect(a.ok && a.reading.kp).toBe(2.67);
    expect(b.ok && b.reading.stale).toBe(false);
    await currentKp(t0 + 16 * 60000);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("falls back to the cached reading when NOAA is down", async () => {
    const t0 = Date.parse("2026-12-06T00:00:00Z");
    await currentKp(t0);
    fetchMock.mockImplementation(async () => {
      throw new Error("network down");
    });
    const r = await currentKp(t0 + 60 * 60000);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.reading.stale).toBe(true);
      expect(r.reading.kp).toBe(2.67);
    }
  });

  it("says so plainly when NOAA is down and nothing is cached", async () => {
    fetchMock.mockImplementation(async () => new Response("bad gateway", { status: 502 }));
    const r = await currentKp(Date.now());
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reason).toContain("HTTP 502");
  });

  it("rejects a garbled body without caching it", async () => {
    fetchMock.mockImplementation(async () => ok({ unexpected: true }));
    const r = await currentKp(Date.now());
    expect(r.ok).toBe(false);
  });
});

describe("content", () => {
  it("sound guide: every fact has a source and an https URL", () => {
    for (const id of SOUND_TOPICS) {
      const t = SOUND_GUIDE[id];
      expect(t.facts.length).toBeGreaterThan(0);
      for (const f of t.facts) {
        expect(f.source.length).toBeGreaterThan(5);
        expect(f.url).toMatch(/^https:\/\//);
        expect(f.text).not.toMatch(BANNED);
        expect(f.text).not.toMatch(NO_DASHES);
      }
    }
    for (const id of ["432_hz", "528_hz"] as const) {
      expect(SOUND_GUIDE[id].facts.some((f) => f.kind === "tradition")).toBe(true);
    }
    expect(SOUND_GUIDE.schumann_resonance.facts[0].text).toContain("7.83 Hz");
  });

  it("matches free-text questions to topics", () => {
    expect(matchTopics("what is pink noise")).toEqual(["pink_noise"]);
    expect(matchTopics("is 7.83 Hz the earth's frequency")).toEqual(["schumann_resonance"]);
    expect(matchTopics("432 vs 528")).toEqual(["432_hz", "528_hz"]);
    expect(matchTopics("hello")).toEqual([]);
  });

  it.each([
    ["brown", 60, 10, 0.5, "m4a"],
    ["pink", 480, 30, 0.3, "flac"],
    ["white", 1, 120, 1, "wav"],
    ["brown", 720, 0, 0.05, "mp3"],
  ] as const)("focus_sound %s %i min is safe to paste", (colour, minutes, fade, volume, format) => {
    const f = focusSound({ colour, minutes, fade_seconds: fade, volume, format });
    for (const cmd of [f.ffmpeg, f.sox]) {
      expect(cmd).not.toMatch(/[|;&`$<>]|\bsudo\b|\bcurl\b|\bwget\b|\brm\b|\bsh\b|\bbash\b|https?:/);
    }
    expect(f.ffmpeg.startsWith("ffmpeg -hide_banner -n ")).toBe(true);
    expect(f.ffmpeg.endsWith(` ${colour}-noise-${minutes}min.${format}`)).toBe(true);
    expect(f.ffmpeg).toContain(`duration=${minutes * 60}`);
    expect(f.sox.startsWith("sox -n ")).toBe(true);
    expect(f.sox).toContain(`${colour}noise`);
    const realFade = Math.min(fade, (minutes * 60) / 2);
    if (realFade > 0) expect(f.ffmpeg).toContain(`afade=t=out:st=${minutes * 60 - realFade}:d=${realFade}`);
    else expect(f.ffmpeg).not.toContain("afade");
  });
});

describe("worker over Streamable HTTP", () => {
  it("initialize", async () => {
    const r = await rpc("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "test", version: "0" } });
    expect(r.status).toBe(200);
    expect(r.json.result.serverInfo.name).toBe("sleep-with-the-earth");
    expect(r.json.result.capabilities.tools).toBeDefined();
    expect(r.headers.get("mcp-session-id")).toBeNull(); // stateless
  });

  it("notifications/initialized is accepted", async () => {
    expect((await rpc("notifications/initialized", {}, null)).status).toBe(202);
  });

  it("tools/list: four tools, each with a title, read-only annotations and schemas", async () => {
    const r = await rpc("tools/list");
    const tools = r.json.result.tools as any[];
    expect(tools.map((t) => t.name).sort()).toEqual(["earth_clock", "earth_tonight", "focus_sound", "sound_guide"]);
    for (const t of tools) {
      expect(t.title).toBeTruthy();
      expect(t.annotations.title).toBe(t.title);
      expect(t.annotations.readOnlyHint).toBe(true);
      expect(t.annotations.destructiveHint).toBe(false);
      expect(t.annotations.idempotentHint).toBe(true);
      expect(typeof t.annotations.openWorldHint).toBe("boolean");
      expect(t.inputSchema.type).toBe("object");
      expect(t.outputSchema.type).toBe("object");
      expect(t.description.length).toBeGreaterThan(40);
      expect(t.description).not.toMatch(PROMO);
    }
    const open = Object.fromEntries(tools.map((t) => [t.name, t.annotations.openWorldHint]));
    expect(open).toEqual({ earth_tonight: true, earth_clock: true, sound_guide: false, focus_sound: false });
  });

  it("earth_tonight for a city", async () => {
    const r = await call("earth_tonight", { city: "Melbourne", date: "2026-12-06" });
    expect(r.isError).toBeFalsy();
    const t = r.content[0].text;
    expect(t).toContain("Melbourne, Australia, night of 2026-12-06 (Australia/Melbourne)");
    expect(t).toMatch(/Sunset 20:3[01]\./);
    expect(t).toContain("Kp 2.67 (quiet)");
    const s = r.structuredContent;
    expect(s.sun.sunset).toMatch(/^2026-12-06T20:3[01]:00\+11:00$/);
    expect(s.moon.phase).toBe("Waning Crescent");
    expect(s.geomagnetic.source).toContain("NOAA");
  });

  it("earth_tonight for coordinates far from any listed city defaults to UTC and says so", async () => {
    const r = await call("earth_tonight", { latitude: -75, longitude: 0, date: "2026-06-21" });
    expect(r.structuredContent.place.timezone_source).toBe("utc_default");
    expect(r.content[0].text).toContain("times are in UTC");
    expect(r.content[0].text).toContain("polar night");
  });

  it("earth_tonight when the sky never gets fully dark", async () => {
    const r = await call("earth_tonight", { city: "Ushuaia", date: "2026-12-21" });
    expect(r.content[0].text).toContain("never gets fully dark");
    expect(r.content[0].text).not.toContain("Fully dark from");
    expect(r.structuredContent.sun.fully_dark).toBeNull();
  });

  it("earth_tonight in the midnight sun", async () => {
    const r = await call("earth_tonight", { city: "Tromso", date: "2026-06-21" });
    expect(r.content[0].text).toContain("does not set");
    expect(r.structuredContent.sun.sunset).toBeNull();
  });

  it("earth_tonight still answers when NOAA is down", async () => {
    fetchMock.mockImplementation(async () => {
      throw new Error("network down");
    });
    const r = await call("earth_tonight", { city: "London", date: "2026-12-06" });
    expect(r.isError).toBeFalsy();
    expect(r.structuredContent.geomagnetic.available).toBe(false);
    expect(r.content[0].text).toContain("unavailable right now");
  });

  it("earth_clock gives ISO times and booleans", async () => {
    const r = await call("earth_clock", { latitude: 51.5, longitude: -0.12, timezone: "Europe/London" });
    const s = r.structuredContent;
    expect(s.now.time).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:00[+-]\d{2}:\d{2}$/);
    for (const k of ["is_sun_up", "is_dark_now", "is_fully_dark_now", "is_moon_up"]) expect(typeof s.now[k]).toBe("boolean");
    expect(s.now.next_sunset).toMatch(/[+-]\d{2}:\d{2}$/);
    expect(JSON.parse(r.content[0].text).now.time).toBe(s.now.time);
  });

  it("sound_guide by topic, by question, and all", async () => {
    const one = await call("sound_guide", { topic: "schumann_resonance" });
    expect(one.content[0].text).toContain("7.83 Hz");
    expect(one.structuredContent.topics).toHaveLength(1);
    const q = await call("sound_guide", { question: "what's the difference with pink noise?" });
    expect(q.structuredContent.topics.map((t: any) => t.id)).toEqual(["pink_noise"]);
    const all = await call("sound_guide", {});
    expect(all.structuredContent.topics).toHaveLength(6);
  });

  it("focus_sound defaults", async () => {
    const r = await call("focus_sound", {});
    expect(r.structuredContent.file).toBe("brown-noise-60min.m4a");
    expect(r.content[0].text).toContain("ffmpeg -hide_banner -n -f lavfi");
    expect(r.content[0].text).toContain("sox -n -r 44100");
  });

  it.each([
    ["earth_tonight", {}, "Give a place"],
    ["earth_tonight", { city: "Atlantis" }, "not in the built-in city list"],
    ["earth_tonight", { latitude: 10 }, "both latitude and longitude"],
    ["earth_tonight", { city: "Paris", latitude: 1, longitude: 2 }, "not both"],
    ["earth_tonight", { city: "Paris", timezone: "Mars/Olympus" }, "not a time zone"],
    ["earth_tonight", { city: "Paris", date: "2026-02-30" }, "not a real calendar date"],
    ["earth_tonight", { city: "Paris", date: "1800-01-01" }, "1950 to 2100"],
    ["earth_clock", { latitude: 95, longitude: 0 }, ""],
    ["earth_tonight", { city: "Paris", date: "6 Dec" }, ""],
    ["sound_guide", { topic: "lullabies" }, ""],
    ["focus_sound", { minutes: 0 }, ""],
    ["focus_sound", { minutes: 10000 }, ""],
    ["focus_sound", { colour: "blue" }, ""],
    ["focus_sound", { format: "exe" }, ""],
  ])("bad input to %s %j is a friendly tool error", async (name, args, expected) => {
    const r = await call(name, args);
    expect(r.isError).toBe(true);
    if (expected) expect(r.content[0].text).toContain(expected);
  });

  it("no reply carries promotion, dashes or health words", async () => {
    const replies = [
      await call("earth_tonight", { city: "Sydney" }),
      await call("earth_clock", { city: "New York" }),
      await call("sound_guide", {}),
      await call("focus_sound", { colour: "pink", minutes: 30 }),
    ];
    for (const r of replies) {
      const all = r.content.map((c) => c.text).join("\n");
      expect(all).not.toMatch(PROMO);
      expect(all).not.toMatch(NO_DASHES);
      expect(all).not.toMatch(BANNED);
    }
  });

  it("GET /mcp is refused in stateless mode", async () => {
    const res = await worker.fetch(new Request(ENDPOINT, { method: "GET", headers: { Accept: "text/event-stream" } }));
    expect(res.status).toBe(405);
  });

  it("root redirects to the connector page, unknown paths 404", async () => {
    const root = await worker.fetch(new Request("https://mcp.sleepwiththeearth.com/"));
    expect(root.status).toBe(302);
    expect(root.headers.get("Location")).toBe("https://sleepwiththeearth.com/mcp");
    expect(await root.text()).toContain("/mcp");
    expect((await worker.fetch(new Request("https://mcp.sleepwiththeearth.com/nope"))).status).toBe(404);
  });
});
