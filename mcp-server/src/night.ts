// One night at one place: sun, twilight and moon events from local noon on the given date
// to local noon the next day, all computed locally (see astronomy.ts).

import {
  ASTRONOMICAL_TWILIGHT_ALT,
  CIVIL_TWILIGHT_ALT,
  SUN_RISE_SET_ALT,
  moonAltitude,
  moonCrossings,
  moonPhase,
  nextPhase,
  sunAltitude,
  sunCrossings,
} from "./astronomy.js";
import { zonedTime } from "./places.js";

export interface Night {
  start: Date; // local noon on the date
  end: Date; // local noon the next day
  sunset: Date | null;
  civilDusk: Date | null; // end of civil twilight
  fullyDark: Date | null; // end of astronomical twilight
  darkUntil: Date | null; // start of astronomical twilight next morning
  sunrise: Date | null;
  /** Set when there is no sunset or no full darkness tonight. */
  sunNote: "midnight_sun" | "polar_night" | "never_fully_dark" | null;
  moonrise: Date[];
  moonset: Date[];
  moonAtMidnight: ReturnType<typeof moonPhase>;
  nextNewMoon: Date;
  nextFullMoon: Date;
}

export function computeNight(lat: number, lon: number, tz: string, date: string): Night {
  const start = zonedTime(date, 12, tz);
  const end = zonedTime(localNextDate(date), 12, tz);

  const rs = sunCrossings(start, end, lat, lon, SUN_RISE_SET_ALT);
  const civil = sunCrossings(start, end, lat, lon, CIVIL_TWILIGHT_ALT);
  const astro = sunCrossings(start, end, lat, lon, ASTRONOMICAL_TWILIGHT_ALT);

  const sunset = rs.find((c) => !c.rising)?.time ?? null;
  const sunrise = rs.find((c) => c.rising && (!sunset || c.time > sunset))?.time ?? null;
  const civilDusk = civil.find((c) => !c.rising)?.time ?? null;
  const fullyDark = astro.find((c) => !c.rising)?.time ?? null;
  const darkUntil = astro.find((c) => c.rising && (!fullyDark || c.time > fullyDark))?.time ?? null;

  let sunNote: Night["sunNote"] = null;
  const midnight = new Date((start.getTime() + end.getTime()) / 2);
  if (!sunset && !sunrise) {
    sunNote = sunAltitude(midnight, lat, lon) > SUN_RISE_SET_ALT ? "midnight_sun" : "polar_night";
  } else if (!fullyDark && !darkUntil) {
    sunNote = "never_fully_dark";
  }

  const moon = moonCrossings(start, end, lat, lon);
  return {
    start,
    end,
    sunset,
    civilDusk,
    fullyDark,
    darkUntil,
    sunrise,
    sunNote,
    moonrise: moon.filter((c) => c.rising).map((c) => c.time),
    moonset: moon.filter((c) => !c.rising).map((c) => c.time),
    moonAtMidnight: moonPhase(midnight),
    nextNewMoon: nextPhase(start, 0),
    nextFullMoon: nextPhase(start, 180),
  };
}

export function localNextDate(date: string): string {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + 1)).toISOString().slice(0, 10);
}

export interface SkyNow {
  sunAltitude: number;
  moonAltitude: number;
  isDark: boolean; // sun below -6 degrees: civil twilight over, lights needed
  isFullyDark: boolean; // sun below -18 degrees
  isSunUp: boolean;
  isMoonUp: boolean;
}

export function skyNow(t: Date, lat: number, lon: number): SkyNow {
  const s = sunAltitude(t, lat, lon);
  const m = moonAltitude(t, lat, lon);
  return {
    sunAltitude: s,
    moonAltitude: m,
    isDark: s < CIVIL_TWILIGHT_ALT,
    isFullyDark: s < ASTRONOMICAL_TWILIGHT_ALT,
    isSunUp: s > SUN_RISE_SET_ALT,
    isMoonUp: m > 0.125,
  };
}

/** Next sunset and sunrise after t, searching up to 48 hours ahead. */
export function nextSunEvents(t: Date, lat: number, lon: number): { sunset: Date | null; sunrise: Date | null } {
  const c = sunCrossings(t, new Date(t.getTime() + 48 * 3600000), lat, lon, SUN_RISE_SET_ALT);
  return {
    sunset: c.find((x) => !x.rising)?.time ?? null,
    sunrise: c.find((x) => x.rising)?.time ?? null,
  };
}
