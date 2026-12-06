// Sun and Moon, computed locally. No network, no ephemeris files.
//
// Sun: Meeus, "Astronomical Algorithms" (2nd ed.), chapter 25 (low accuracy, about 0.01 degree).
// Moon: Meeus chapter 47, the largest terms of tables 47.A and 47.B (about 0.01 to 0.03 degree
// in longitude, enough for rise and set to about a minute).
// Rise, set and twilight: the altitude is sampled every 5 minutes over the night and every
// crossing is refined by bisection to under 10 seconds.
// Checked against the US Naval Observatory and the JPL DE421 ephemeris in test/astronomy.test.ts.

const RAD = Math.PI / 180;
const DEG = 180 / Math.PI;
const DELTA_T_SECONDS = 69; // TT minus UT, 2020s value; changes the Moon's place by under 0.01 degree.

/** Altitudes, in degrees, that define the events. */
export const SUN_RISE_SET_ALT = -0.833; // upper limb on the horizon, standard refraction
export const CIVIL_TWILIGHT_ALT = -6;
export const ASTRONOMICAL_TWILIGHT_ALT = -18;

const norm360 = (x: number) => ((x % 360) + 360) % 360;
const sind = (x: number) => Math.sin(x * RAD);
const cosd = (x: number) => Math.cos(x * RAD);

export function julianDay(t: Date): number {
  return t.getTime() / 86400000 + 2440587.5;
}

function centuriesTT(t: Date): number {
  return (julianDay(t) + DELTA_T_SECONDS / 86400 - 2451545.0) / 36525;
}

/** Greenwich mean sidereal time in degrees (Meeus 12.4). */
export function gmst(t: Date): number {
  const jd = julianDay(t);
  const T = (jd - 2451545.0) / 36525;
  return norm360(280.46061837 + 360.98564736629 * (jd - 2451545.0) + 0.000387933 * T * T - (T * T * T) / 38710000);
}

function obliquity(T: number): number {
  const omega = 125.04452 - 1934.136261 * T;
  const eps0 = 23 + (26 + (21.448 - 46.815 * T - 0.00059 * T * T + 0.001813 * T * T * T) / 60) / 60;
  return eps0 + 0.00256 * cosd(omega);
}

export interface Equatorial {
  ra: number; // degrees
  dec: number; // degrees
}

export interface SunPosition extends Equatorial {
  lambda: number; // apparent ecliptic longitude, degrees
  distanceKm: number;
}

export function sunPosition(t: Date): SunPosition {
  const T = centuriesTT(t);
  const L0 = 280.46646 + 36000.76983 * T + 0.0003032 * T * T;
  const M = 357.52911 + 35999.05029 * T - 0.0001537 * T * T;
  const e = 0.016708634 - 0.000042037 * T - 0.0000001267 * T * T;
  const C =
    (1.914602 - 0.004817 * T - 0.000014 * T * T) * sind(M) +
    (0.019993 - 0.000101 * T) * sind(2 * M) +
    0.000289 * sind(3 * M);
  const trueLong = L0 + C;
  const nu = M + C;
  const R = (1.000001018 * (1 - e * e)) / (1 + e * cosd(nu)); // AU
  const omega = 125.04 - 1934.136 * T;
  const lambda = norm360(trueLong - 0.00569 - 0.00478 * sind(omega));
  const eps = obliquity(T);
  const ra = norm360(Math.atan2(cosd(eps) * sind(lambda), cosd(lambda)) * DEG);
  const dec = Math.asin(sind(eps) * sind(lambda)) * DEG;
  return { ra, dec, lambda, distanceKm: R * 149597870.7 };
}

// Meeus table 47.A: D, M, M', F, longitude (1e-6 degree), distance (1e-3 km).
const MOON_LR: readonly [number, number, number, number, number, number][] = [
  [0, 0, 1, 0, 6288774, -20905355], [2, 0, -1, 0, 1274027, -3699111], [2, 0, 0, 0, 658314, -2955968],
  [0, 0, 2, 0, 213618, -569925], [0, 1, 0, 0, -185116, 48888], [0, 0, 0, 2, -114332, -3149],
  [2, 0, -2, 0, 58793, 246158], [2, -1, -1, 0, 57066, -152138], [2, 0, 1, 0, 53322, -170733],
  [2, -1, 0, 0, 45758, -204586], [0, 1, -1, 0, -40923, -129620], [1, 0, 0, 0, -34720, 108743],
  [0, 1, 1, 0, -30383, 104755], [2, 0, 0, -2, 15327, 10321], [0, 0, 1, 2, -12528, 0],
  [0, 0, 1, -2, 10980, 79661], [4, 0, -1, 0, 10675, -34782], [0, 0, 3, 0, 10034, -23210],
  [4, 0, -2, 0, 8548, -21636], [2, 1, -1, 0, -7888, 24208], [2, 1, 0, 0, -6766, 30824],
  [1, 0, -1, 0, -5163, -8379], [1, 1, 0, 0, 4987, -16675], [2, -1, 1, 0, 4036, -12831],
  [2, 0, 2, 0, 3994, -10445], [4, 0, 0, 0, 3861, -11650], [2, 0, -3, 0, 3665, 14403],
  [0, 1, -2, 0, -2689, -7003], [2, 0, -1, 2, -2602, 0], [2, -1, -2, 0, 2390, 10056],
  [1, 0, 1, 0, -2348, 6322], [2, -2, 0, 0, 2236, -9884], [0, 1, 2, 0, -2120, 5751],
  [0, 2, 0, 0, -2069, 0], [2, -2, -1, 0, 2048, -4950], [2, 0, 1, -2, -1773, 4130],
  [2, 0, 0, 2, -1595, 0], [4, -1, -1, 0, 1215, -3958], [0, 0, 2, 2, -1110, 0],
  [3, 0, -1, 0, -892, 3258], [2, 1, 1, 0, -810, 2616], [4, -1, -2, 0, 759, -1897],
  [0, 2, -1, 0, -713, -2117], [2, 2, -1, 0, -700, 2354], [2, 1, -2, 0, 691, 0],
  [2, -1, 0, -2, 596, 0], [4, 0, 1, 0, 549, -1423], [0, 0, 4, 0, 537, -1117],
  [4, -1, 0, 0, 520, -1571], [1, 0, -2, 0, -487, -1739],
];

// Meeus table 47.B: D, M, M', F, latitude (1e-6 degree).
const MOON_B: readonly [number, number, number, number, number][] = [
  [0, 0, 0, 1, 5128122], [0, 0, 1, 1, 280602], [0, 0, 1, -1, 277693], [2, 0, 0, -1, 173237],
  [2, 0, -1, 1, 55413], [2, 0, -1, -1, 46271], [2, 0, 0, 1, 32573], [0, 0, 2, 1, 17198],
  [2, 0, 1, -1, 9266], [0, 0, 2, -1, 8822], [2, -1, 0, -1, 8216], [2, 0, -2, -1, 4324],
  [2, 0, 1, 1, 4200], [2, 1, 0, -1, -3359], [2, -1, -1, 1, 2463], [2, -1, 0, 1, 2211],
  [2, -1, -1, -1, 2065], [0, 1, -1, -1, -1870], [4, 0, -1, -1, 1828], [0, 1, 0, 1, -1794],
  [0, 0, 0, 3, -1749], [0, 1, -1, 1, -1565], [1, 0, 0, 1, -1491], [0, 1, 1, 1, -1475],
  [0, 1, 1, -1, -1410], [0, 1, 0, -1, -1344], [1, 0, 0, -1, -1335], [0, 0, 3, 1, 1107],
  [4, 0, 0, -1, 1021], [4, 0, -1, 1, 833],
];

export interface MoonPosition extends Equatorial {
  lambda: number; // apparent ecliptic longitude, degrees
  beta: number; // ecliptic latitude, degrees
  distanceKm: number;
  parallax: number; // horizontal parallax, degrees
}

export function moonPosition(t: Date): MoonPosition {
  const T = centuriesTT(t);
  const T2 = T * T, T3 = T2 * T, T4 = T3 * T;
  const Lp = norm360(218.3164477 + 481267.88123421 * T - 0.0015786 * T2 + T3 / 538841 - T4 / 65194000);
  const D = norm360(297.8501921 + 445267.1114034 * T - 0.0018819 * T2 + T3 / 545868 - T4 / 113065000);
  const M = norm360(357.5291092 + 35999.0502909 * T - 0.0001536 * T2 + T3 / 24490000);
  const Mp = norm360(134.9633964 + 477198.8675055 * T + 0.0087414 * T2 + T3 / 69699 - T4 / 14712000);
  const F = norm360(93.272095 + 483202.0175233 * T - 0.0036539 * T2 - T3 / 3526000 + T4 / 863310000);
  const E = 1 - 0.002516 * T - 0.0000074 * T2;
  const A1 = 119.75 + 131.849 * T;
  const A2 = 53.09 + 479264.29 * T;
  const A3 = 313.45 + 481266.484 * T;

  let sl = 0, sr = 0, sb = 0;
  for (const [d, m, mp, f, l, r] of MOON_LR) {
    const arg = d * D + m * M + mp * Mp + f * F;
    const e = Math.abs(m) === 1 ? E : Math.abs(m) === 2 ? E * E : 1;
    sl += l * e * sind(arg);
    sr += r * e * cosd(arg);
  }
  for (const [d, m, mp, f, b] of MOON_B) {
    const e = Math.abs(m) === 1 ? E : Math.abs(m) === 2 ? E * E : 1;
    sb += b * e * sind(d * D + m * M + mp * Mp + f * F);
  }
  sl += 3958 * sind(A1) + 1962 * sind(Lp - F) + 318 * sind(A2);
  sb += -2235 * sind(Lp) + 382 * sind(A3) + 175 * sind(A1 - F) + 175 * sind(A1 + F) + 127 * sind(Lp - Mp) - 115 * sind(Lp + Mp);

  const omega = 125.04452 - 1934.136261 * T;
  const lambda = norm360(Lp + sl / 1e6 - 0.00478 * sind(omega)); // with nutation in longitude
  const beta = sb / 1e6;
  const distanceKm = 385000.56 + sr / 1000;
  const eps = obliquity(T);
  const ra = norm360(
    Math.atan2(sind(lambda) * cosd(eps) - Math.tan(beta * RAD) * sind(eps), cosd(lambda)) * DEG,
  );
  const dec = Math.asin(sind(beta) * cosd(eps) + cosd(beta) * sind(eps) * sind(lambda)) * DEG;
  const parallax = Math.asin(6378.14 / distanceKm) * DEG;
  return { ra, dec, lambda, beta, distanceKm, parallax };
}

/** Geocentric altitude in degrees (no refraction; the event altitudes allow for it). */
export function altitude(pos: Equatorial, t: Date, lat: number, lon: number): number {
  const H = gmst(t) + lon - pos.ra;
  const s = sind(lat) * sind(pos.dec) + cosd(lat) * cosd(pos.dec) * cosd(H);
  return Math.asin(Math.max(-1, Math.min(1, s))) * DEG;
}

export const sunAltitude = (t: Date, lat: number, lon: number) => altitude(sunPosition(t), t, lat, lon);
export const moonAltitude = (t: Date, lat: number, lon: number) => altitude(moonPosition(t), t, lat, lon);

/** Moon rise and set altitude for geocentric coordinates (Meeus 15: 0.7275 parallax minus 0.5667). */
function moonEventAltitude(t: Date): number {
  return 0.7275 * moonPosition(t).parallax - 0.5667;
}

export interface Crossing {
  time: Date;
  rising: boolean;
}

/** Every time f(t) crosses zero between start and end, refined to under 10 seconds. */
export function findCrossings(f: (t: Date) => number, start: Date, end: Date, stepMinutes = 5): Crossing[] {
  const out: Crossing[] = [];
  const step = stepMinutes * 60000;
  let t0 = start.getTime();
  let v0 = f(new Date(t0));
  while (t0 < end.getTime()) {
    const t1 = Math.min(t0 + step, end.getTime());
    const v1 = f(new Date(t1));
    if ((v0 < 0 && v1 >= 0) || (v0 >= 0 && v1 < 0)) {
      let a = t0, b = t1, va = v0;
      while (b - a > 5000) {
        const m = (a + b) / 2;
        const vm = f(new Date(m));
        if ((va < 0) === (vm < 0)) { a = m; va = vm; } else { b = m; }
      }
      out.push({ time: new Date(Math.round((a + b) / 2)), rising: v0 < 0 });
    }
    t0 = t1;
    v0 = v1;
  }
  return out;
}

export function sunCrossings(start: Date, end: Date, lat: number, lon: number, alt: number): Crossing[] {
  return findCrossings((t) => sunAltitude(t, lat, lon) - alt, start, end);
}

export function moonCrossings(start: Date, end: Date, lat: number, lon: number): Crossing[] {
  return findCrossings((t) => moonAltitude(t, lat, lon) - moonEventAltitude(t), start, end);
}

export interface MoonPhase {
  elongation: number; // Moon minus Sun ecliptic longitude, 0 to 360 degrees
  illumination: number; // 0 to 1
  waxing: boolean;
  name: string;
}

const PHASE_NAMES = [
  "New Moon", "Waxing Crescent", "First Quarter", "Waxing Gibbous",
  "Full Moon", "Waning Gibbous", "Last Quarter", "Waning Crescent",
] as const;

export function moonPhase(t: Date): MoonPhase {
  const s = sunPosition(t);
  const m = moonPosition(t);
  const elongation = norm360(m.lambda - s.lambda);
  // Phase angle from the Sun-Moon angular distance (Meeus 48.2 and 48.3).
  const cosPsi = cosd(m.beta) * cosd(m.lambda - s.lambda);
  const psi = Math.acos(Math.max(-1, Math.min(1, cosPsi)));
  const i = Math.atan2(s.distanceKm * Math.sin(psi), m.distanceKm - s.distanceKm * Math.cos(psi));
  const illumination = (1 + Math.cos(i)) / 2;
  // A principal phase is named within about half a day of it (the Moon gains about 12.2 degrees a day).
  const principal = [0, 90, 180, 270].findIndex((p) => {
    const d = Math.abs(((elongation - p + 540) % 360) - 180);
    return d <= 6;
  });
  const name = principal >= 0 ? PHASE_NAMES[principal * 2] : PHASE_NAMES[Math.floor(elongation / 90) * 2 + 1];
  return { elongation, illumination, waxing: elongation < 180, name };
}

/** The next time after t that the Moon reaches the given elongation (0 new, 180 full). */
export function nextPhase(t: Date, target: 0 | 90 | 180 | 270): Date {
  const f = (d: Date) => ((moonPhase(d).elongation - target + 540) % 360) - 180; // -180 to 180, rises through 0
  const crossings = findCrossings(f, t, new Date(t.getTime() + 31 * 86400000), 360).filter(
    (c) => c.rising,
  );
  return crossings[0].time;
}
