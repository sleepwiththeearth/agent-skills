#!/usr/bin/env python3
"""Tonight's sky for a place: sunset, full darkness, sunrise, moon phase, moonrise and moonset.

Standard library only. No network: the Sun and Moon are computed here (Meeus, "Astronomical
Algorithms", chapters 25 and 47), the same method as the Sleep with the Earth MCP server.
Rise and set times agree with the US Naval Observatory to within a minute.

Usage:
  python3 earth_tonight.py --lat -37.8136 --lon 144.9631 --tz Australia/Melbourne [--date 2026-12-06] [--json]
"""

import argparse
import json
import math
import sys
from datetime import date as Date, datetime, timedelta, timezone
from zoneinfo import ZoneInfo

RAD = math.pi / 180
DELTA_T = 69.0  # seconds, TT minus UT in the 2020s
SUN_RISE_SET = -0.833
CIVIL = -6.0
ASTRO = -18.0


def norm(x):
    return x % 360.0


def sind(x):
    return math.sin(x * RAD)


def cosd(x):
    return math.cos(x * RAD)


def jd(t):
    return t.timestamp() / 86400.0 + 2440587.5


def gmst(t):
    j = jd(t)
    T = (j - 2451545.0) / 36525
    return norm(280.46061837 + 360.98564736629 * (j - 2451545.0) + 0.000387933 * T * T - T ** 3 / 38710000)


def centuries(t):
    return (jd(t) + DELTA_T / 86400 - 2451545.0) / 36525


def obliquity(T):
    om = 125.04452 - 1934.136261 * T
    e0 = 23 + (26 + (21.448 - 46.815 * T - 0.00059 * T * T + 0.001813 * T ** 3) / 60) / 60
    return e0 + 0.00256 * cosd(om)


def sun(t):
    T = centuries(t)
    L0 = 280.46646 + 36000.76983 * T + 0.0003032 * T * T
    M = 357.52911 + 35999.05029 * T - 0.0001537 * T * T
    e = 0.016708634 - 0.000042037 * T
    C = (1.914602 - 0.004817 * T) * sind(M) + (0.019993 - 0.000101 * T) * sind(2 * M) + 0.000289 * sind(3 * M)
    R = 1.000001018 * (1 - e * e) / (1 + e * cosd(M + C))
    lam = norm(L0 + C - 0.00569 - 0.00478 * sind(125.04 - 1934.136 * T))
    eps = obliquity(T)
    ra = norm(math.degrees(math.atan2(cosd(eps) * sind(lam), cosd(lam))))
    dec = math.degrees(math.asin(sind(eps) * sind(lam)))
    return ra, dec, lam, R * 149597870.7


# Meeus table 47.A (D, M, M', F, longitude 1e-6 deg, distance 1e-3 km) and 47.B (latitude).
LR = [
    (0, 0, 1, 0, 6288774, -20905355), (2, 0, -1, 0, 1274027, -3699111), (2, 0, 0, 0, 658314, -2955968),
    (0, 0, 2, 0, 213618, -569925), (0, 1, 0, 0, -185116, 48888), (0, 0, 0, 2, -114332, -3149),
    (2, 0, -2, 0, 58793, 246158), (2, -1, -1, 0, 57066, -152138), (2, 0, 1, 0, 53322, -170733),
    (2, -1, 0, 0, 45758, -204586), (0, 1, -1, 0, -40923, -129620), (1, 0, 0, 0, -34720, 108743),
    (0, 1, 1, 0, -30383, 104755), (2, 0, 0, -2, 15327, 10321), (0, 0, 1, 2, -12528, 0),
    (0, 0, 1, -2, 10980, 79661), (4, 0, -1, 0, 10675, -34782), (0, 0, 3, 0, 10034, -23210),
    (4, 0, -2, 0, 8548, -21636), (2, 1, -1, 0, -7888, 24208), (2, 1, 0, 0, -6766, 30824),
    (1, 0, -1, 0, -5163, -8379), (1, 1, 0, 0, 4987, -16675), (2, -1, 1, 0, 4036, -12831),
    (2, 0, 2, 0, 3994, -10445), (4, 0, 0, 0, 3861, -11650), (2, 0, -3, 0, 3665, 14403),
    (0, 1, -2, 0, -2689, -7003), (2, 0, -1, 2, -2602, 0), (2, -1, -2, 0, 2390, 10056),
    (1, 0, 1, 0, -2348, 6322), (2, -2, 0, 0, 2236, -9884), (0, 1, 2, 0, -2120, 5751),
    (0, 2, 0, 0, -2069, 0), (2, -2, -1, 0, 2048, -4950), (2, 0, 1, -2, -1773, 4130),
    (2, 0, 0, 2, -1595, 0), (4, -1, -1, 0, 1215, -3958), (0, 0, 2, 2, -1110, 0),
    (3, 0, -1, 0, -892, 3258), (2, 1, 1, 0, -810, 2616), (4, -1, -2, 0, 759, -1897),
    (0, 2, -1, 0, -713, -2117), (2, 2, -1, 0, -700, 2354), (2, 1, -2, 0, 691, 0),
    (2, -1, 0, -2, 596, 0), (4, 0, 1, 0, 549, -1423), (0, 0, 4, 0, 537, -1117),
    (4, -1, 0, 0, 520, -1571), (1, 0, -2, 0, -487, -1739),
]
B = [
    (0, 0, 0, 1, 5128122), (0, 0, 1, 1, 280602), (0, 0, 1, -1, 277693), (2, 0, 0, -1, 173237),
    (2, 0, -1, 1, 55413), (2, 0, -1, -1, 46271), (2, 0, 0, 1, 32573), (0, 0, 2, 1, 17198),
    (2, 0, 1, -1, 9266), (0, 0, 2, -1, 8822), (2, -1, 0, -1, 8216), (2, 0, -2, -1, 4324),
    (2, 0, 1, 1, 4200), (2, 1, 0, -1, -3359), (2, -1, -1, 1, 2463), (2, -1, 0, 1, 2211),
    (2, -1, -1, -1, 2065), (0, 1, -1, -1, -1870), (4, 0, -1, -1, 1828), (0, 1, 0, 1, -1794),
    (0, 0, 0, 3, -1749), (0, 1, -1, 1, -1565), (1, 0, 0, 1, -1491), (0, 1, 1, 1, -1475),
    (0, 1, 1, -1, -1410), (0, 1, 0, -1, -1344), (1, 0, 0, -1, -1335), (0, 0, 3, 1, 1107),
    (4, 0, 0, -1, 1021), (4, 0, -1, 1, 833),
]


def moon(t):
    T = centuries(t)
    T2, T3, T4 = T * T, T ** 3, T ** 4
    Lp = norm(218.3164477 + 481267.88123421 * T - 0.0015786 * T2 + T3 / 538841 - T4 / 65194000)
    D = norm(297.8501921 + 445267.1114034 * T - 0.0018819 * T2 + T3 / 545868 - T4 / 113065000)
    M = norm(357.5291092 + 35999.0502909 * T - 0.0001536 * T2 + T3 / 24490000)
    Mp = norm(134.9633964 + 477198.8675055 * T + 0.0087414 * T2 + T3 / 69699 - T4 / 14712000)
    F = norm(93.272095 + 483202.0175233 * T - 0.0036539 * T2 - T3 / 3526000 + T4 / 863310000)
    E = 1 - 0.002516 * T - 0.0000074 * T2
    A1, A2, A3 = 119.75 + 131.849 * T, 53.09 + 479264.29 * T, 313.45 + 481266.484 * T
    sl = sr = sb = 0.0
    for d, m, mp, f, l, r in LR:
        e = E if abs(m) == 1 else E * E if abs(m) == 2 else 1
        a = d * D + m * M + mp * Mp + f * F
        sl += l * e * sind(a)
        sr += r * e * cosd(a)
    for d, m, mp, f, b in B:
        e = E if abs(m) == 1 else E * E if abs(m) == 2 else 1
        sb += b * e * sind(d * D + m * M + mp * Mp + f * F)
    sl += 3958 * sind(A1) + 1962 * sind(Lp - F) + 318 * sind(A2)
    sb += -2235 * sind(Lp) + 382 * sind(A3) + 175 * sind(A1 - F) + 175 * sind(A1 + F) + 127 * sind(Lp - Mp) - 115 * sind(Lp + Mp)
    lam = norm(Lp + sl / 1e6 - 0.00478 * sind(125.04452 - 1934.136261 * T))
    beta = sb / 1e6
    dist = 385000.56 + sr / 1000
    eps = obliquity(T)
    ra = norm(math.degrees(math.atan2(sind(lam) * cosd(eps) - math.tan(beta * RAD) * sind(eps), cosd(lam))))
    dec = math.degrees(math.asin(sind(beta) * cosd(eps) + cosd(beta) * sind(eps) * sind(lam)))
    par = math.degrees(math.asin(6378.14 / dist))
    return ra, dec, lam, beta, dist, par


def altitude(ra, dec, t, lat, lon):
    H = gmst(t) + lon - ra
    s = sind(lat) * sind(dec) + cosd(lat) * cosd(dec) * cosd(H)
    return math.degrees(math.asin(max(-1.0, min(1.0, s))))


def sun_alt(t, lat, lon):
    ra, dec, _, _ = sun(t)
    return altitude(ra, dec, t, lat, lon)


def moon_minus_horizon(t, lat, lon):
    ra, dec, _, _, _, par = moon(t)
    return altitude(ra, dec, t, lat, lon) - (0.7275 * par - 0.5667)


def crossings(f, start, end, step_min=5):
    """Every zero crossing of f between start and end, refined to under 10 seconds."""
    out = []
    step = timedelta(minutes=step_min)
    t0, v0 = start, f(start)
    while t0 < end:
        t1 = min(t0 + step, end)
        v1 = f(t1)
        if (v0 < 0) != (v1 < 0):
            a, b, va = t0, t1, v0
            while (b - a).total_seconds() > 5:
                m = a + (b - a) / 2
                vm = f(m)
                if (va < 0) == (vm < 0):
                    a, va = m, vm
                else:
                    b = m
            out.append((a + (b - a) / 2, v0 < 0))
        t0, v0 = t1, v1
    return out


PHASES = ["New Moon", "Waxing Crescent", "First Quarter", "Waxing Gibbous",
          "Full Moon", "Waning Gibbous", "Last Quarter", "Waning Crescent"]


def moon_phase(t):
    _, _, ls, rs = sun(t)
    _, _, lm, bm, dm, _ = moon(t)
    elong = norm(lm - ls)
    psi = math.acos(max(-1.0, min(1.0, cosd(bm) * cosd(lm - ls))))
    i = math.atan2(rs * math.sin(psi), dm - rs * math.cos(psi))
    illum = (1 + math.cos(i)) / 2
    for k, p in enumerate((0, 90, 180, 270)):
        if abs(((elong - p + 540) % 360) - 180) <= 6:
            return PHASES[k * 2], illum, elong
    return PHASES[int(elong // 90) * 2 + 1], illum, elong


def night(lat, lon, tz, day):
    zone = ZoneInfo(tz)
    start = datetime(day.year, day.month, day.day, 12, tzinfo=zone).astimezone(timezone.utc)
    nxt = day + timedelta(days=1)
    end = datetime(nxt.year, nxt.month, nxt.day, 12, tzinfo=zone).astimezone(timezone.utc)

    def sun_events(alt):
        return crossings(lambda t: sun_alt(t, lat, lon) - alt, start, end)

    rs, civ, ast = sun_events(SUN_RISE_SET), sun_events(CIVIL), sun_events(ASTRO)
    sunset = next((t for t, up in rs if not up), None)
    sunrise = next((t for t, up in rs if up and (sunset is None or t > sunset)), None)
    dusk = next((t for t, up in civ if not up), None)
    dark = next((t for t, up in ast if not up), None)
    dawn = next((t for t, up in ast if up and (dark is None or t > dark)), None)
    mid = start + (end - start) / 2
    note = None
    if sunset is None and sunrise is None:
        note = "midnight sun" if sun_alt(mid, lat, lon) > SUN_RISE_SET else "polar night"
    elif dark is None and dawn is None:
        note = "never fully dark"
    mc = crossings(lambda t: moon_minus_horizon(t, lat, lon), start, end)
    name, illum, _ = moon_phase(mid)
    loc = lambda t: t.astimezone(zone).isoformat(timespec="minutes") if t else None
    return {
        "timezone": tz,
        "date": day.isoformat(),
        "sunset": loc(sunset),
        "civil_dusk": loc(dusk),
        "fully_dark": loc(dark),
        "dark_until": loc(dawn),
        "sunrise": loc(sunrise),
        "note": note,
        "moon_phase": name,
        "moon_illumination_percent": round(illum * 100),
        "moonrise": [loc(t) for t, up in mc if up],
        "moonset": [loc(t) for t, up in mc if not up],
    }


def main():
    ap = argparse.ArgumentParser(description="Tonight's sun and moon for a place, computed locally.")
    ap.add_argument("--lat", type=float, required=True, help="latitude, north positive")
    ap.add_argument("--lon", type=float, required=True, help="longitude, east positive")
    ap.add_argument("--tz", default="UTC", help="IANA time zone, e.g. Europe/London (default UTC)")
    ap.add_argument("--date", help="YYYY-MM-DD, the evening of the night (default today in --tz)")
    ap.add_argument("--json", action="store_true", help="print JSON")
    a = ap.parse_args()
    if not (-90 <= a.lat <= 90 and -180 <= a.lon <= 180):
        sys.exit("Latitude must be -90 to 90 and longitude -180 to 180.")
    try:
        zone = ZoneInfo(a.tz)
    except Exception:
        sys.exit(f'"{a.tz}" is not a time zone this system knows. Use an IANA name such as Europe/London.')
    day = Date.fromisoformat(a.date) if a.date else datetime.now(zone).date()
    r = night(a.lat, a.lon, a.tz, day)
    if a.json:
        print(json.dumps(r, indent=2))
        return
    hm = lambda s: s[11:16] + ("" if s[:10] == r["date"] else f" ({s[:10]})") if s else "none"
    print(f'Night of {r["date"]} ({r["timezone"]})')
    if r["note"] in ("midnight sun", "polar night"):
        print(f'No sunset or sunrise tonight: {r["note"]}.')
    else:
        print(f'Sunset {hm(r["sunset"])}. Fully dark from {hm(r["fully_dark"])} until {hm(r["dark_until"])}. Sunrise {hm(r["sunrise"])}.')
        if r["note"]:
            print(f'The sky is {r["note"]} tonight.')
    print(f'Moon: {r["moon_phase"]}, {r["moon_illumination_percent"]}% lit at midnight. '
          f'Moonrise {", ".join(map(hm, r["moonrise"])) or "none"}. Moonset {", ".join(map(hm, r["moonset"])) or "none"}.')


if __name__ == "__main__":
    main()
