// Astronomy against reference values: rise and set from the US Naval Observatory API (to the minute),
// twilight, illumination, phases and positions from JPL DE421 through Skyfield. See reference.json.

import { describe, expect, it } from "vitest";
import ref from "./reference.json";
import { moonPhase, moonPosition, nextPhase, sunPosition } from "../src/astronomy.js";
import { computeNight } from "../src/night.js";

const min = (a: Date | null, b: string | null) => (a && b ? Math.abs(a.getTime() - Date.parse(b)) / 60000 : NaN);

function sepArcsec(a1: number, d1: number, a2: number, d2: number): number {
  const R = Math.PI / 180;
  const c = Math.sin(d1 * R) * Math.sin(d2 * R) + Math.cos(d1 * R) * Math.cos(d2 * R) * Math.cos((a1 - a2) * R);
  return (Math.acos(Math.min(1, c)) / R) * 3600;
}

describe("positions against DE421", () => {
  it.each(ref.positions.map((p) => [p.t, p] as const))("%s", (_t, p) => {
    const t = new Date(p.t);
    const s = sunPosition(t);
    const m = moonPosition(t);
    expect(sepArcsec(s.ra, s.dec, p.sun[0], p.sun[1])).toBeLessThan(60); // 1 arcminute
    expect(sepArcsec(m.ra, m.dec, p.moon[0], p.moon[1])).toBeLessThan(60);
    expect(Math.abs(m.distanceKm - p.moon[2])).toBeLessThan(100);
  });
});

describe("nights against the US Naval Observatory and DE421", () => {
  it.each(ref.nights.map((n) => [`${n.name} ${n.date}`, n] as const))("%s", (_label, r) => {
    const n = computeNight(r.lat, r.lon, r.tz, r.date);

    if (r.sunset) expect(min(n.sunset, r.sunset)).toBeLessThanOrEqual(2);
    else expect(n.sunset).toBeNull();
    if (r.sunrise) expect(min(n.sunrise, r.sunrise)).toBeLessThanOrEqual(2);
    else expect(n.sunrise).toBeNull();
    if (r.fullyDark) expect(min(n.fullyDark, r.fullyDark)).toBeLessThanOrEqual(2);
    else expect(n.fullyDark).toBeNull();
    if (r.darkUntil) expect(min(n.darkUntil, r.darkUntil)).toBeLessThanOrEqual(2);
    else expect(n.darkUntil).toBeNull();

    // Every moon event we report is within 3 minutes of one the Naval Observatory lists (D and D+1).
    for (const t of n.moonrise) expect(Math.min(...r.moonrise.map((x) => min(t, x)))).toBeLessThanOrEqual(3);
    for (const t of n.moonset) expect(Math.min(...r.moonset.map((x) => min(t, x)))).toBeLessThanOrEqual(3);
  });

  it("names the polar cases", () => {
    const tromsoJune = computeNight(69.6492, 18.9553, "Europe/Oslo", "2026-06-21");
    expect(tromsoJune.sunNote).toBe("midnight_sun");
    const tromsoDec = computeNight(69.6492, 18.9553, "Europe/Oslo", "2026-12-21");
    expect(tromsoDec.sunNote).toBe("polar_night");
    expect(tromsoDec.fullyDark).not.toBeNull();
    const london = computeNight(51.5074, -0.1278, "Europe/London", "2026-06-21");
    expect(london.sunNote).toBe("never_fully_dark");
    expect(london.sunset).not.toBeNull();
    const ushuaia = computeNight(-54.8019, -68.303, "America/Argentina/Ushuaia", "2026-12-21");
    expect(ushuaia.sunNote).toBe("never_fully_dark");
  });

  it("handles a daylight-saving change (New York, clocks back on 1 Nov 2026)", () => {
    const n = computeNight(40.7128, -74.006, "America/New_York", "2026-10-31");
    expect(n.end.getTime() - n.start.getTime()).toBe(25 * 3600000); // noon to noon across the change is 25 hours
    expect(n.start.toISOString()).toBe("2026-10-31T16:00:00.000Z");
    expect(n.end.toISOString()).toBe("2026-11-01T17:00:00.000Z");
  });
});

describe("moon phase against DE421", () => {
  it.each(ref.illumination.map((i) => [i.t, i] as const))("illumination %s", (_t, i) => {
    expect(Math.abs(moonPhase(new Date(i.t)).illumination - i.illum)).toBeLessThan(0.01);
  });

  it("next new and full moon within 10 minutes", () => {
    const start = new Date("2026-12-01T12:00:00Z");
    const newRef = ref.phases.find((p) => p.phase === 0 && Date.parse(p.t) > start.getTime())!;
    const fullRef = ref.phases.find((p) => p.phase === 2 && Date.parse(p.t) > start.getTime())!;
    expect(min(nextPhase(start, 0), newRef.t)).toBeLessThan(10);
    expect(min(nextPhase(start, 180), fullRef.t)).toBeLessThan(10);
  });

  it("phase names", () => {
    expect(moonPhase(new Date("2026-12-09T00:51:51Z")).name).toBe("New Moon");
    expect(moonPhase(new Date("2026-12-24T01:28:14Z")).name).toBe("Full Moon");
    expect(moonPhase(new Date("2026-12-06T13:00:00Z")).name).toBe("Waning Crescent");
    expect(moonPhase(new Date("2026-12-20T12:00:00Z")).name).toBe("Waxing Gibbous");
  });
});
