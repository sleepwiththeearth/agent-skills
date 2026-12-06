// The MCP server definition: four read-only tools.
//
// earth_tonight and earth_clock compute the Sun and Moon locally and read NOAA's public Kp feed.
// sound_guide and focus_sound return static text. Nothing is stored and no user data is kept.
//
// Extension point: a further read-only tool goes in buildServer() below. A tool that reads an outside
// source gets a fetch module beside geomagnetic.ts (cached the same way, with the source's attribution),
// READ_ONLY_OPEN annotations and an outputSchema, like earth_tonight.

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import {
  LINKS,
  SOUND_GUIDE,
  SOUND_TOPICS,
  focusSound,
  focusSoundText,
  matchTopics,
  soundGuideText,
  type SoundTopic,
} from "./content.js";
import { currentKp } from "./geomagnetic.js";
import { computeNight, nextSunEvents, skyNow } from "./night.js";
import {
  cityNames,
  clockLocal,
  findCity,
  isValidTimeZone,
  isoLocal,
  localDate,
  nearestCity,
  type Place,
} from "./places.js";

export const SERVER_NAME = "sleep-with-the-earth";
export const SERVER_VERSION = "0.1.0";

/** Tools that read the outside world (NOAA's feed): read-only, but open world. */
const READ_ONLY_OPEN = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true } as const;
/** Tools that return built-in text only. */
const READ_ONLY_CLOSED = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false } as const;

type ToolResult = {
  content: { type: "text"; text: string }[];
  structuredContent?: Record<string, unknown>;
  isError?: boolean;
};

const fail = (message: string): ToolResult => ({ content: [{ type: "text", text: message }], isError: true });

// ---------------------------------------------------------------------------------------------
// Shared place and date input.

const placeInput = {
  city: z
    .string()
    .min(2)
    .max(80)
    .optional()
    .describe('A major city from the built-in list, e.g. "Melbourne" or "Portland, United States". Use latitude and longitude for anywhere else.'),
  latitude: z.number().min(-90).max(90).optional().describe("Latitude in decimal degrees, north positive (-90 to 90)"),
  longitude: z.number().min(-180).max(180).optional().describe("Longitude in decimal degrees, east positive (-180 to 180)"),
  timezone: z
    .string()
    .min(1)
    .max(64)
    .optional()
    .describe('IANA time zone, e.g. "Australia/Melbourne". Optional: a city brings its own; for coordinates the nearest listed city within 300 km is used, otherwise UTC.'),
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD")
    .optional()
    .describe("The night to describe, YYYY-MM-DD in the place's time zone (default: today there). Sunset is on this date, sunrise the next morning."),
};

interface ResolvedPlace {
  label: string;
  lat: number;
  lon: number;
  timezone: string;
  timezoneSource: "city" | "given" | "nearest_city" | "utc_default";
  date: string;
}

type PlaceArgs = { city?: string; latitude?: number; longitude?: number; timezone?: string; date?: string };

function resolvePlace(args: PlaceArgs, now: Date): ResolvedPlace | string {
  const hasCoords = args.latitude !== undefined || args.longitude !== undefined;
  if (args.city && hasCoords) return "Give either a city or latitude and longitude, not both.";
  if (args.timezone && !isValidTimeZone(args.timezone)) {
    return `"${args.timezone}" is not a time zone I recognise. Use an IANA name such as "Europe/London" or "Australia/Sydney".`;
  }

  let label: string, lat: number, lon: number, timezone: string, timezoneSource: ResolvedPlace["timezoneSource"];
  if (args.city) {
    const c: Place | undefined = findCity(args.city);
    if (!c) {
      return `"${args.city}" is not in the built-in city list. Give latitude and longitude instead (and a time zone if you know it). Listed cities: ${cityNames()}.`;
    }
    label = `${c.name}, ${c.country}`;
    lat = c.lat;
    lon = c.lon;
    timezone = args.timezone ?? c.timezone;
    timezoneSource = args.timezone ? "given" : "city";
  } else if (args.latitude !== undefined && args.longitude !== undefined) {
    lat = args.latitude;
    lon = args.longitude;
    label = `${lat.toFixed(4)}, ${lon.toFixed(4)}`;
    if (args.timezone) {
      timezone = args.timezone;
      timezoneSource = "given";
    } else {
      const near = nearestCity(lat, lon);
      if (near.km <= 300) {
        timezone = near.city.timezone;
        timezoneSource = "nearest_city";
        label += ` (near ${near.city.name})`;
      } else {
        timezone = "UTC";
        timezoneSource = "utc_default";
      }
    }
  } else if (hasCoords) {
    return "Give both latitude and longitude.";
  } else {
    return "Give a place: a city name, or latitude and longitude.";
  }

  let date = args.date ?? localDate(now, timezone);
  if (args.date) {
    const [y, m, d] = args.date.split("-").map(Number);
    const check = new Date(Date.UTC(y, m - 1, d));
    if (check.getUTCFullYear() !== y || check.getUTCMonth() !== m - 1 || check.getUTCDate() !== d) {
      return `"${args.date}" is not a real calendar date.`;
    }
    if (y < 1950 || y > 2100) return "Dates from 1950 to 2100 are supported.";
    date = args.date;
  }
  return { label, lat, lon, timezone, timezoneSource, date };
}

const tzNote = (p: ResolvedPlace): string | null =>
  p.timezoneSource === "nearest_city"
    ? `Times use ${p.timezone}, the time zone of the nearest listed city. Pass timezone to change it.`
    : p.timezoneSource === "utc_default"
      ? "No time zone given and no listed city nearby, so times are in UTC. Pass timezone for local times."
      : null;

const SUN_NOTE_TEXT = {
  midnight_sun: "The sun does not set tonight (midnight sun).",
  polar_night: "The sun does not rise above the horizon in this period (polar night).",
  never_fully_dark: "The sky never gets fully dark tonight, because the sun stays less than 18 degrees below the horizon.",
} as const;

const pct = (x: number) => `${Math.round(x * 100)}%`;

// ---------------------------------------------------------------------------------------------
// Output schemas (structuredContent).

const isoOrNull = z.string().nullable();
const kpSchema = z
  .object({
    available: z.boolean(),
    kp: z.number().nullable(),
    level: z.string().nullable(),
    observed_at: z.string().nullable(),
    fetched_at: z.string().nullable(),
    stale: z.boolean(),
    note: z.string().nullable(),
    source: z.string(),
    source_url: z.string(),
  })
  .describe("Current planetary Kp from NOAA SWPC (a reading for now, not for the requested date)");

const placeSchema = z.object({
  label: z.string(),
  latitude: z.number(),
  longitude: z.number(),
  timezone: z.string(),
  timezone_source: z.enum(["city", "given", "nearest_city", "utc_default"]),
});

const tonightOutput = {
  place: placeSchema,
  date: z.string(),
  sun: z.object({
    sunset: isoOrNull,
    civil_dusk: isoOrNull,
    fully_dark: isoOrNull,
    dark_until: isoOrNull,
    sunrise: isoOrNull,
    note: z.enum(["midnight_sun", "polar_night", "never_fully_dark"]).nullable(),
  }),
  moon: z.object({
    phase: z.string(),
    illumination_percent: z.number(),
    waxing: z.boolean(),
    moonrise: z.array(z.string()),
    moonset: z.array(z.string()),
    next_new_moon: z.string(),
    next_full_moon: z.string(),
  }),
  geomagnetic: kpSchema,
  accuracy: z.string(),
};

const clockOutput = {
  ...tonightOutput,
  now: z.object({
    time: z.string(),
    sun_altitude_deg: z.number(),
    moon_altitude_deg: z.number(),
    is_sun_up: z.boolean(),
    is_dark_now: z.boolean(),
    is_fully_dark_now: z.boolean(),
    is_moon_up: z.boolean(),
    next_sunset: isoOrNull,
    next_sunrise: isoOrNull,
  }),
};

const ACCURACY =
  "Sun and Moon computed locally with Meeus's algorithms. Tested against the US Naval Observatory and JPL's DE421 ephemeris at nine places in both hemispheres, " +
  "the Arctic included: sunrise, sunset, moonrise and moonset within 1 minute, full darkness within a few seconds. Times assume a sea-level horizon and standard " +
  "refraction; hills, height and unusual air can move real events by a few minutes.";

// ---------------------------------------------------------------------------------------------

export interface Deps {
  now?: () => Date;
  kp?: typeof currentKp;
}

async function buildNightData(p: ResolvedPlace, deps: Required<Deps>) {
  const n = computeNight(p.lat, p.lon, p.timezone, p.date);
  const iso = (t: Date | null) => (t ? isoLocal(t, p.timezone) : null);
  const kpRes = await deps.kp();
  const geomagnetic = kpRes.ok
    ? {
        available: true,
        kp: kpRes.reading.kp,
        level: kpRes.reading.level,
        observed_at: kpRes.reading.observedAt,
        fetched_at: kpRes.reading.fetchedAt,
        stale: kpRes.reading.stale,
        note: kpRes.reading.stale ? "NOAA could not be reached; this is the last reading fetched." : null,
        source: kpRes.reading.source,
        source_url: kpRes.reading.sourceUrl,
      }
    : {
        available: false,
        kp: null,
        level: null,
        observed_at: null,
        fetched_at: null,
        stale: false,
        note: kpRes.reason,
        source: "NOAA Space Weather Prediction Center, planetary K-index",
        source_url: "https://www.swpc.noaa.gov/products/planetary-k-index",
      };
  const data = {
    place: { label: p.label, latitude: p.lat, longitude: p.lon, timezone: p.timezone, timezone_source: p.timezoneSource },
    date: p.date,
    sun: {
      sunset: iso(n.sunset),
      civil_dusk: iso(n.civilDusk),
      fully_dark: iso(n.fullyDark),
      dark_until: iso(n.darkUntil),
      sunrise: iso(n.sunrise),
      note: n.sunNote,
    },
    moon: {
      phase: n.moonAtMidnight.name,
      illumination_percent: Math.round(n.moonAtMidnight.illumination * 100),
      waxing: n.moonAtMidnight.waxing,
      moonrise: n.moonrise.map((t) => isoLocal(t, p.timezone)),
      moonset: n.moonset.map((t) => isoLocal(t, p.timezone)),
      next_new_moon: isoLocal(n.nextNewMoon, p.timezone),
      next_full_moon: isoLocal(n.nextFullMoon, p.timezone),
    },
    geomagnetic,
    accuracy: ACCURACY,
  };
  return { n, data };
}

function tonightText(p: ResolvedPlace, n: ReturnType<typeof computeNight>, data: Awaited<ReturnType<typeof buildNightData>>["data"]): string {
  const c = (t: Date | null) => (t ? clockLocal(t, p.timezone, p.date) : "none");
  const lines = [`${p.label}, night of ${p.date} (${p.timezone})`];
  if (n.sunNote === "midnight_sun" || n.sunNote === "polar_night") {
    lines.push(SUN_NOTE_TEXT[n.sunNote]);
    if (n.sunNote === "polar_night") {
      lines.push(n.fullyDark ? `Fully dark from ${c(n.fullyDark)} until ${c(n.darkUntil)}.` : "The sky does not get fully dark either.");
    }
  } else {
    const dark = n.fullyDark ? ` Fully dark from ${c(n.fullyDark)}${n.darkUntil ? ` until ${c(n.darkUntil)}` : ""}.` : "";
    lines.push(`Sunset ${c(n.sunset)}.${dark} Sunrise ${c(n.sunrise)}.`);
    if (n.sunNote) lines.push(SUN_NOTE_TEXT[n.sunNote]);
  }
  const rise = n.moonrise.map(c).join(" and ") || "none in this night";
  const set = n.moonset.map(c).join(" and ") || "none in this night";
  lines.push(
    `Moon: ${data.moon.phase}, ${pct(n.moonAtMidnight.illumination)} lit at midnight. Moonrise ${rise}. Moonset ${set}.`,
    `Next new moon ${clockLocal(n.nextNewMoon, p.timezone, "")}, next full moon ${clockLocal(n.nextFullMoon, p.timezone, "")}.`,
  );
  const g = data.geomagnetic;
  lines.push(
    g.available
      ? `Geomagnetic activity now: Kp ${g.kp} (${g.level}), NOAA reading for the 3 hours from ${g.observed_at}${g.stale ? ", the last reading fetched because NOAA could not be reached" : ""}. Source: ${g.source}.`
      : `Geomagnetic activity: unavailable right now. ${g.note}`,
  );
  const note = tzNote(p);
  if (note) lines.push(note);
  return lines.join("\n");
}

export function buildServer(deps: Deps = {}): McpServer {
  const d: Required<Deps> = { now: deps.now ?? (() => new Date()), kp: deps.kp ?? (() => currentKp()) };
  const server = new McpServer(
    { name: SERVER_NAME, title: "Sleep with the Earth", version: SERVER_VERSION, websiteUrl: LINKS.docs },
    {
      instructions:
        "Read-only facts about the night, by Sleep with the Earth: sunset, full darkness, sunrise, the Moon's phase, moonrise and moonset " +
        "for any place and date, and current geomagnetic activity from NOAA. Also plain, sourced notes on brown, pink and white noise, " +
        "432 Hz, 528 Hz and the Schumann resonance, and a ready command to make plain noise with ffmpeg or SoX. " +
        "The tools return text and data; they never change anything and store nothing.",
    },
  );

  server.registerTool(
    "earth_tonight",
    {
      title: "Earth tonight",
      description:
        "Tonight's sky for a place: sunset, end of astronomical twilight (fully dark), sunrise, moon phase and illumination, moonrise and moonset, " +
        "the next new and full moon, and current geomagnetic activity (planetary Kp from NOAA). Give a major city or latitude and longitude, and optionally a date.",
      inputSchema: placeInput,
      outputSchema: tonightOutput,
      annotations: { title: "Earth tonight", ...READ_ONLY_OPEN },
    },
    async (args) => {
      const p = resolvePlace(args, d.now());
      if (typeof p === "string") return fail(p);
      const { n, data } = await buildNightData(p, d);
      return { content: [{ type: "text", text: tonightText(p, n, data) }], structuredContent: data };
    },
  );

  server.registerTool(
    "earth_clock",
    {
      title: "Earth clock",
      description:
        "The same facts as earth_tonight, shaped for automation: ISO 8601 times with the place's UTC offset, plus booleans for right now " +
        "(is_sun_up, is_dark_now = sun more than 6 degrees below the horizon, is_fully_dark_now = more than 18 degrees, is_moon_up) and the next sunset and sunrise. " +
        "For scripting lights and evening routines.",
      inputSchema: placeInput,
      outputSchema: clockOutput,
      annotations: { title: "Earth clock", ...READ_ONLY_OPEN },
    },
    async (args) => {
      const now = d.now();
      const p = resolvePlace(args, now);
      if (typeof p === "string") return fail(p);
      const { data } = await buildNightData(p, d);
      const s = skyNow(now, p.lat, p.lon);
      const next = nextSunEvents(now, p.lat, p.lon);
      const out = {
        ...data,
        now: {
          time: isoLocal(now, p.timezone),
          sun_altitude_deg: Math.round(s.sunAltitude * 10) / 10,
          moon_altitude_deg: Math.round(s.moonAltitude * 10) / 10,
          is_sun_up: s.isSunUp,
          is_dark_now: s.isDark,
          is_fully_dark_now: s.isFullyDark,
          is_moon_up: s.isMoonUp,
          next_sunset: next.sunset ? isoLocal(next.sunset, p.timezone) : null,
          next_sunrise: next.sunrise ? isoLocal(next.sunrise, p.timezone) : null,
        },
      };
      return { content: [{ type: "text", text: JSON.stringify(out, null, 2) }], structuredContent: out };
    },
  );

  server.registerTool(
    "sound_guide",
    {
      title: "Sound guide",
      description:
        "Plain, sourced notes on brown, pink and white noise, the 432 Hz and 528 Hz tunings (described as traditions people choose), and the Schumann resonance " +
        "(about 7.83 Hz, measured by research stations). Each fact carries its source. No health or sleep claims.",
      inputSchema: {
        topic: z
          .enum(["all", ...SOUND_TOPICS])
          .optional()
          .describe("One topic, or all (default all, unless question names one)"),
        question: z.string().min(1).max(300).optional().describe('Optional free-text question, e.g. "what is pink noise"; used to pick topics'),
      },
      outputSchema: {
        topics: z.array(
          z.object({
            id: z.string(),
            title: z.string(),
            facts: z.array(z.object({ text: z.string(), kind: z.enum(["fact", "tradition"]), source: z.string(), url: z.string() })),
          }),
        ),
      },
      annotations: { title: "Sound guide", ...READ_ONLY_CLOSED },
    },
    async ({ topic, question }) => {
      let ids: SoundTopic[];
      if (topic && topic !== "all") ids = [topic];
      else if (question && !topic) ids = matchTopics(question);
      else ids = [...SOUND_TOPICS];
      if (ids.length === 0) ids = [...SOUND_TOPICS];
      const topics = ids.map((id) => SOUND_GUIDE[id]);
      return { content: [{ type: "text", text: soundGuideText(topics) }], structuredContent: { topics } };
    },
  );

  server.registerTool(
    "focus_sound",
    {
      title: "Focus sound command",
      description:
        "A ready, safe command to make plain brown, pink or white noise of a chosen length with a fade in and out: ffmpeg, plus a SoX alternative, " +
        "with one line on what each flag does. The command writes one audio file in the current folder; no downloads, no pipes, no administrator rights.",
      inputSchema: {
        colour: z.enum(["brown", "pink", "white"]).optional().describe("Noise colour (default brown)"),
        minutes: z.number().int().min(1).max(720).optional().describe("Length in minutes, 1 to 720 (default 60)"),
        fade_seconds: z.number().int().min(0).max(120).optional().describe("Fade in and fade out, seconds, 0 to 120 (default 10)"),
        volume: z.number().min(0.05).max(1).optional().describe("Noise amplitude, 0.05 to 1 (default 0.5)"),
        format: z.enum(["m4a", "flac", "wav", "mp3"]).optional().describe("Output format for ffmpeg (default m4a)"),
      },
      outputSchema: {
        file: z.string(),
        ffmpeg: z.string(),
        sox: z.string(),
        sox_file: z.string(),
        flags: z.array(z.object({ flag: z.string(), meaning: z.string() })),
        approx_size_mb: z.number(),
      },
      annotations: { title: "Focus sound command", ...READ_ONLY_CLOSED },
    },
    async (args) => {
      const o = {
        colour: args.colour ?? "brown",
        minutes: args.minutes ?? 60,
        fade_seconds: args.fade_seconds ?? 10,
        volume: args.volume ?? 0.5,
        format: args.format ?? "m4a",
      } as const;
      const f = focusSound(o);
      return { content: [{ type: "text", text: focusSoundText(f, o) }], structuredContent: { ...f } };
    },
  );

  return server;
}
