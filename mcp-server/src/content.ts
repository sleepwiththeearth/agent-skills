// Static text for sound_guide and focus_sound. Every fact carries its source.
// No advice about health or sleep outcomes, and nothing about any product's own sounds.

export const LINKS = {
  docs: "https://sleepwiththeearth.com/mcp",
  site: "https://sleepwiththeearth.com",
} as const;

export interface Fact {
  text: string;
  kind: "fact" | "tradition";
  source: string;
  url: string;
}

export interface Topic {
  id: SoundTopic;
  title: string;
  facts: Fact[];
}

export const SOUND_TOPICS = [
  "brown_noise",
  "pink_noise",
  "white_noise",
  "432_hz",
  "528_hz",
  "schumann_resonance",
] as const;
export type SoundTopic = (typeof SOUND_TOPICS)[number];

const W = (page: string) => `https://en.wikipedia.org/wiki/${page}`;

export const SOUND_GUIDE: Record<SoundTopic, Topic> = {
  brown_noise: {
    id: "brown_noise",
    title: "Brown noise",
    facts: [
      {
        text: "Brown noise is random sound whose power falls by 6 dB for every octave up the scale, so most of its energy sits in the low frequencies. It sounds deep, like a steady rumble.",
        kind: "fact",
        source: "Wikipedia, Brownian noise",
        url: W("Brownian_noise"),
      },
      {
        text: "It is named after the botanist Robert Brown and Brownian motion, not the colour. It is also called red noise or random walk noise.",
        kind: "fact",
        source: "Wikipedia, Brownian noise",
        url: W("Brownian_noise"),
      },
    ],
  },
  pink_noise: {
    id: "pink_noise",
    title: "Pink noise",
    facts: [
      {
        text: "Pink noise carries the same energy in every octave. Its power falls by about 3 dB per octave, so it sounds fuller in the bass than white noise and brighter than brown noise.",
        kind: "fact",
        source: "Wikipedia, Pink noise",
        url: W("Pink_noise"),
      },
      {
        text: "It is also called 1/f noise, because its power is inversely proportional to frequency.",
        kind: "fact",
        source: "Wikipedia, Pink noise",
        url: W("Pink_noise"),
      },
    ],
  },
  white_noise: {
    id: "white_noise",
    title: "White noise",
    facts: [
      {
        text: "White noise has equal intensity at every frequency, a flat power spectrum. Because each octave up holds twice as many frequencies, it sounds bright and hissing.",
        kind: "fact",
        source: "Wikipedia, White noise",
        url: W("White_noise"),
      },
      {
        text: "The name comes from white light, which mixes all visible colours.",
        kind: "fact",
        source: "Wikipedia, White noise",
        url: W("White_noise"),
      },
    ],
  },
  "432_hz": {
    id: "432_hz",
    title: "432 Hz",
    facts: [
      {
        text: "The international standard tuning puts the A above middle C at 440 Hz. It was adopted by the International Organization for Standardization in 1955 and reaffirmed in 1975 as ISO 16.",
        kind: "fact",
        source: "Wikipedia, Concert pitch",
        url: W("Concert_pitch"),
      },
      {
        text: "432 Hz is an alternative tuning for that A, sometimes called Verdi tuning. Many people choose music tuned to 432 Hz for meditation and rest. It is a tradition and a preference, not a measured effect.",
        kind: "tradition",
        source: "Wikipedia, Concert pitch",
        url: W("Concert_pitch"),
      },
    ],
  },
  "528_hz": {
    id: "528_hz",
    title: "528 Hz",
    facts: [
      {
        text: "528 Hz is one of the solfeggio frequencies, a set of six tones described in the 1970s and popular in meditation music today. It is a tradition and a preference, not a measured effect.",
        kind: "tradition",
        source: "Science Feedback, review of claims about solfeggio frequencies",
        url: "https://science.feedback.org/review/no-evidence-support-claim-solfeggio-frequencies-remove-toxins-from-body/",
      },
      {
        text: "The set is usually given as 396, 417, 528, 639, 741 and 852 Hz.",
        kind: "tradition",
        source: "Science Feedback, review of claims about solfeggio frequencies",
        url: "https://science.feedback.org/review/no-evidence-support-claim-solfeggio-frequencies-remove-toxins-from-body/",
      },
    ],
  },
  schumann_resonance: {
    id: "schumann_resonance",
    title: "The Schumann resonance",
    facts: [
      {
        text: "The Schumann resonances are natural electromagnetic resonances of the space between the Earth's surface and the ionosphere. The lowest, the fundamental, is about 7.83 Hz, with higher peaks near 14, 20, 26 and 33 Hz.",
        kind: "fact",
        source: "Wikipedia, Schumann resonances",
        url: W("Schumann_resonances"),
      },
      {
        text: "Lightning keeps the cavity ringing. About 2,000 thunderstorms are active around the world at any moment, giving roughly 50 lightning strikes a second.",
        kind: "fact",
        source: "Wikipedia, Schumann resonances",
        url: W("Schumann_resonances"),
      },
      {
        text: "The physicist Winfried Otto Schumann predicted the resonance in 1952. Balser and Wagner first measured it clearly in 1960, and research stations around the world record it today.",
        kind: "fact",
        source: "Balser and Wagner, Nature 188, 638 to 641 (1960); Wikipedia, Schumann resonances",
        url: W("Schumann_resonances"),
      },
      {
        text: "At 7.83 Hz it is far below the range of human hearing, which starts at about 20 Hz. It is measured with magnetic coils and antennas, not heard.",
        kind: "fact",
        source: "Wikipedia, Hearing range; Wikipedia, Schumann resonances",
        url: W("Hearing_range"),
      },
    ],
  },
};

const ALIASES: [RegExp, SoundTopic][] = [
  [/brown|red noise|brownian/i, "brown_noise"],
  [/pink|1\/f/i, "pink_noise"],
  [/white/i, "white_noise"],
  [/432|verdi/i, "432_hz"],
  [/528|solfeggio/i, "528_hz"],
  [/schumann|7\.83|earth.?s? (own )?frequency|earth resonance/i, "schumann_resonance"],
];

/** Topics matching a free-text question, or every topic when nothing matches. */
export function matchTopics(question: string): SoundTopic[] {
  const hits = ALIASES.filter(([re]) => re.test(question)).map(([, t]) => t);
  return [...new Set(hits)];
}

export function soundGuideText(topics: Topic[]): string {
  const blocks = topics.map((t) => {
    const lines = t.facts.map((f) => `- ${f.text} (${f.kind === "tradition" ? "tradition; " : ""}source: ${f.source}, ${f.url})`);
    return `## ${t.title}\n${lines.join("\n")}`;
  });
  return (
    blocks.join("\n\n") +
    "\n\nThese notes describe what each sound or tuning is. They make no claim about health or sleep."
  );
}

// ---------------------------------------------------------------------------------------------
// focus_sound: a plain noise file made with ffmpeg or SoX on the user's own machine.
// Generic noise only. Every value in the command comes from validated numbers and fixed words,
// never from free text, so the command is safe to paste.

export type NoiseColour = "brown" | "pink" | "white";
export type AudioFormat = "m4a" | "flac" | "wav" | "mp3";

export interface FocusSoundOptions {
  colour: NoiseColour;
  minutes: number;
  fade_seconds: number;
  volume: number; // 0.05 to 1, the noise amplitude
  format: AudioFormat;
}

const FFMPEG_CODEC: Record<AudioFormat, string> = {
  m4a: "-c:a aac -b:a 160k",
  flac: "-c:a flac",
  wav: "-c:a pcm_s16le",
  mp3: "-c:a libmp3lame -b:a 160k",
};

/** Megabytes for one hour of mono audio at 44.1 kHz, roughly. */
const MB_PER_HOUR: Record<AudioFormat, number> = { m4a: 72, flac: 400, wav: 318, mp3: 72 };

export interface FocusSound {
  file: string;
  ffmpeg: string;
  sox: string;
  sox_file: string;
  flags: { flag: string; meaning: string }[];
  approx_size_mb: number;
}

export function focusSound(o: FocusSoundOptions): FocusSound {
  const seconds = Math.round(o.minutes * 60);
  const fade = Math.min(o.fade_seconds, Math.floor(seconds / 2));
  const amp = Math.round(o.volume * 100) / 100;
  const file = `${o.colour}-noise-${o.minutes}min.${o.format}`;
  const filters = fade > 0 ? ` -af "afade=t=in:d=${fade},afade=t=out:st=${seconds - fade}:d=${fade}"` : "";
  const ffmpeg =
    `ffmpeg -hide_banner -n -f lavfi -i "anoisesrc=color=${o.colour}:amplitude=${amp}:duration=${seconds}:sample_rate=44100"` +
    `${filters} ${FFMPEG_CODEC[o.format]} ${file}`;
  // SoX writes wav and flac everywhere; m4a and mp3 depend on how it was built, so SoX uses flac for those.
  const soxFormat = o.format === "wav" ? "wav" : "flac";
  const soxFile = `${o.colour}-noise-${o.minutes}min.${soxFormat}`;
  const soxFade = fade > 0 ? ` fade q ${fade} ${seconds} ${fade}` : "";
  const sox = `sox -n -r 44100 -c 1 ${soxFile} synth ${seconds} ${o.colour}noise${soxFade} vol ${amp}`;
  const flags = [
    { flag: "-hide_banner", meaning: "ffmpeg prints less start-up text." },
    { flag: "-n", meaning: "ffmpeg stops rather than overwrite a file that already exists." },
    { flag: "-f lavfi -i anoisesrc=...", meaning: `generates ${o.colour} noise inside ffmpeg; no input file is read.` },
    { flag: `amplitude=${amp}`, meaning: "the loudness of the noise, from 0 to 1. Lower is quieter." },
    { flag: `duration=${seconds}`, meaning: `the length in seconds (${o.minutes} minutes).` },
    { flag: "sample_rate=44100", meaning: "CD-quality sample rate." },
    ...(fade > 0
      ? [{ flag: "-af afade=...", meaning: `fades in over the first ${fade} seconds and out over the last ${fade}.` }]
      : []),
    { flag: FFMPEG_CODEC[o.format], meaning: `the ${o.format} encoder${o.format === "mp3" ? " (needs ffmpeg built with LAME)" : ""}.` },
    { flag: file, meaning: "the output file, written to the current folder." },
    { flag: "sox -n", meaning: "SoX uses no input file." },
    { flag: `synth ${seconds} ${o.colour}noise`, meaning: `SoX generates ${seconds} seconds of ${o.colour} noise.` },
    ...(fade > 0 ? [{ flag: `fade q ${fade} ${seconds} ${fade}`, meaning: "SoX fades in and out with a smooth curve." }] : []),
    { flag: `vol ${amp}`, meaning: "SoX sets the loudness. SoX replaces a file of the same name without asking." },
  ];
  return {
    file,
    ffmpeg,
    sox,
    sox_file: soxFile,
    flags,
    approx_size_mb: Math.max(1, Math.round((MB_PER_HOUR[o.format] * o.minutes) / 60)),
  };
}

export function focusSoundText(f: FocusSound, o: FocusSoundOptions): string {
  return [
    `${o.minutes} minutes of plain ${o.colour} noise, written to ${f.file} (about ${f.approx_size_mb} MB).`,
    "",
    "ffmpeg:",
    f.ffmpeg,
    "",
    `SoX alternative (writes ${f.sox_file}):`,
    f.sox,
    "",
    "What each part does:",
    ...f.flags.map((x) => `- ${x.flag}: ${x.meaning}`),
    "",
    "Both commands only write one new audio file in the current folder. They download nothing and need no administrator rights.",
  ].join("\n");
}
