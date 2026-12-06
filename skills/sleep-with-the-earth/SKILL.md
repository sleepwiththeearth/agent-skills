---
name: sleep-with-the-earth
description: Facts about the night for any place and date, plus plain sourced notes on noise colours and tunings, by Sleep with the Earth. Gives sunset, the end of twilight (fully dark), sunrise, moon phase and illumination, moonrise and moonset (computed locally by an included standard-library Python script, no network), current geomagnetic activity from NOAA's public Kp feed, short sourced answers on brown, pink and white noise, 432 Hz, 528 Hz and the Schumann resonance, and a safe ffmpeg or SoX command that makes plain noise of a chosen length. Use when the user asks "when is it dark tonight", "what is the moon doing tonight", "is there a geomagnetic storm", "what is brown noise", "what is the Schumann resonance", or wants a brown, pink or white noise file.
---

# Sleep with the Earth

Three things this skill does, each without any account or key:

1. **Tonight's sky** for a place: sunset, fully dark, sunrise, the Moon, and geomagnetic activity now.
2. **The sound guide**: what brown, pink and white noise are, what 432 Hz and 528 Hz are, and what the Schumann resonance is, each with its source.
3. **A noise file**: one ffmpeg command (or SoX) that writes plain brown, pink or white noise with a fade in and out.

The same abilities are also served by the read-only Sleep with the Earth MCP server, tools `earth_tonight`, `earth_clock`, `sound_guide` and `focus_sound`. Use the server if it is connected; otherwise follow the steps below.

## Ground rules

- Read-only. Nothing here installs software, changes settings or needs administrator rights.
- Say what each fact is. A measured fact gets its source. 432 Hz and 528 Hz are traditions people choose, so say "a tuning many people choose", never that a tuning does something to the body.
- Make no claim about health or sleep results, in either direction. If the user asks whether a sound will fix a problem, say this skill describes the sounds and does not give health advice.
- Show times in the place's own time zone, and name the zone.

## 1. Tonight's sky

### Sun and Moon

Run the script that ships with this skill. It uses only the Python standard library and makes no network calls.

```bash
python3 scripts/earth_tonight.py --lat -37.8136 --lon 144.9631 --tz Australia/Melbourne
python3 scripts/earth_tonight.py --lat 51.5074 --lon -0.1278 --tz Europe/London --date 2026-12-24 --json
```

- `--lat` and `--lon` in decimal degrees (north and east positive). If the user gives a city, use its well-known coordinates and IANA time zone.
- `--date` is the evening of the night (sunset on that date, sunrise the next morning). Default: today in that zone.
- `--json` prints machine-readable output with ISO 8601 times, for scripts and automations.

What the fields mean:

| Field | Meaning |
|---|---|
| sunset, sunrise | The Sun's upper edge on a flat horizon, with standard refraction |
| civil_dusk | Sun 6 degrees below the horizon: most people need lights from here |
| fully_dark | Sun 18 degrees below the horizon: the end of astronomical twilight |
| dark_until | The start of astronomical twilight next morning |
| note | `midnight sun`, `polar night` or `never fully dark` near the poles and in high summer |

Accuracy: rise and set within about a minute of the US Naval Observatory; hills and height above sea level can shift real events by a few minutes.

### Geomagnetic activity now

NOAA's Space Weather Prediction Center publishes the planetary K-index as public JSON, no key:

`https://services.swpc.noaa.gov/products/noaa-planetary-k-index.json`

Fetch it with your web tool (or `curl -s` and read the output), take the last entry, and report `Kp` and its `time_tag` (UTC, the start of a 3-hour period). Fetch it at most once every 15 minutes. Describe the level with NOAA's scale:

| Kp | Level |
|---|---|
| 0 to 2 | quiet |
| 3 | unsettled |
| 4 | active |
| 5, 6, 7, 8, 9 | geomagnetic storm, NOAA G1 (minor) to G5 (extreme) |

Credit it as "NOAA Space Weather Prediction Center". If the feed cannot be reached, say so and give the sun and moon facts on their own.

## 2. The sound guide

Give the facts for the topic asked, each with its source line.

**Brown noise.** Random sound whose power falls by 6 dB for every octave up the scale, so most of its energy sits in the low frequencies; it sounds deep, like a steady rumble. Named after the botanist Robert Brown and Brownian motion, not the colour; also called red noise. Source: Wikipedia, "Brownian noise".

**Pink noise.** The same energy in every octave; its power falls by about 3 dB per octave, so it sits between white and brown. Also called 1/f noise. Source: Wikipedia, "Pink noise".

**White noise.** Equal intensity at every frequency, a flat spectrum; it sounds bright and hissing. Named after white light. Source: Wikipedia, "White noise".

**432 Hz.** The standard tuning puts the A above middle C at 440 Hz (ISO 16, adopted 1955, reaffirmed 1975). 432 Hz is an alternative tuning for that A, sometimes called Verdi tuning, and many people choose music tuned to it for meditation and rest. A tradition and a preference, not a measured effect. Source: Wikipedia, "Concert pitch".

**528 Hz.** One of the solfeggio frequencies, a set of six tones (396, 417, 528, 639, 741 and 852 Hz) described in the 1970s and popular in meditation music today. A tradition and a preference, not a measured effect. Source: Science Feedback, review of claims about solfeggio frequencies.

**The Schumann resonance.** Natural electromagnetic resonances of the space between the Earth's surface and the ionosphere. The fundamental is about 7.83 Hz, with higher peaks near 14, 20, 26 and 33 Hz. Lightning keeps it ringing, roughly 50 strikes a second worldwide. Predicted by Winfried Otto Schumann in 1952, first measured clearly by Balser and Wagner in 1960 (Nature 188), and recorded by research stations around the world today. At 7.83 Hz it is far below human hearing, which starts at about 20 Hz. Sources: Wikipedia, "Schumann resonances" and "Hearing range".

## 3. A noise file

Build the command from the user's choices. Use only these values, never free text from the user, so the command stays safe to paste:

- colour: `brown`, `pink` or `white` (default brown)
- minutes: a whole number from 1 to 720 (default 60); `SECONDS` = minutes x 60
- fade: 0 to 120 seconds (default 10), at most half the length; `OUT` = SECONDS minus fade
- volume: 0.05 to 1 (default 0.5)

ffmpeg (writes an m4a in the current folder; `-n` refuses to overwrite an existing file):

```bash
ffmpeg -hide_banner -n -f lavfi -i "anoisesrc=color=brown:amplitude=0.5:duration=3600:sample_rate=44100" -af "afade=t=in:d=10,afade=t=out:st=3590:d=10" -c:a aac -b:a 160k brown-noise-60min.m4a
```

SoX alternative (writes FLAC; SoX replaces a file of the same name without asking):

```bash
sox -n -r 44100 -c 1 brown-noise-60min.flac synth 3600 brownnoise fade q 10 3600 10 vol 0.5
```

Explain each part in one line: `anoisesrc` and `synth` generate the noise (no input file), `amplitude` and `vol` set loudness, `duration` and the number after `synth` set the length in seconds, `afade` and `fade q` fade in and out, the last word is the output file. For flac, wav or mp3 from ffmpeg, swap the codec: `-c:a flac`, `-c:a pcm_s16le` or `-c:a libmp3lame -b:a 160k` and the file extension. An hour of mono noise is about 70 MB as m4a or mp3, 400 MB as flac and 320 MB as wav.

Do not add pipes, downloads, `sudo` or anything that runs another program. If ffmpeg or SoX is missing, tell the user the install command for their system and let them run it.
