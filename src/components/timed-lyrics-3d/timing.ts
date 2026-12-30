export type TimedWord = { time: number; text: string };
export type TimedLyricLine = { time: number; text: string; words?: TimedWord[] };
export type TranslationTrack = ReadonlyMap<number, TimedLyricLine | string>;

// Plain translations have no word clock. Never borrow marks from the original.
export function translationAt(track: TranslationTrack | undefined, time: number): TimedLyricLine | undefined {
  const entry = track?.get(time);
  if (!entry) return;
  return typeof entry === "string" ? { time, text: entry } : entry;
}

const stamp = "(\\d{1,3}):([0-5]\\d)(?:\\.(\\d{1,3}))?";
const timeOf = (m: RegExpMatchArray) =>
  Number(m[1]) * 60000 + Number(m[2]) * 1000 + Number((m[3] || "").padEnd(3, "0"));

/** Millisecond timestamps; never infer word timing from line duration. */
export function parseTimedLyrics(raw?: string | null): TimedLyricLine[] {
  if (typeof raw !== "string") return [];
  const result: TimedLyricLine[] = [];
  for (const line of raw.split(/\r?\n/)) {
    const tags = [...line.matchAll(new RegExp("\\[" + stamp + "\\]", "g"))];
    if (!tags.length) continue;
    const body = line.replace(new RegExp("\\[" + stamp + "\\]", "g"), "");
    const marks = [...body.matchAll(new RegExp("<" + stamp + ">", "g"))];
    const text = body.replace(/<\d{1,3}:\d{1,2}(?:\.\d+)?>/g, "").trim();
    if (!text) continue;
    const words = marks.map((m, i) => ({
      time: timeOf(m),
      text: body.slice(m.index! + m[0].length, marks[i + 1]?.index ?? body.length),
    }));
    const valid =
      marks.length > 0 &&
      !body.slice(0, marks[0].index).trim() &&
      words.every((word, i) => i === 0 || word.time >= words[i - 1].time);
    for (const tag of tags) {
      const time = timeOf(tag);
      // Repeated line tags have no independent word timings; retain a plain line.
      const timed = valid && tags.length === 1 && words[0].time >= time;
      result.push({ time, text, ...(timed ? { words } : {}) });
    }
  }
  return result.sort((a, b) => a.time - b.time);
}

// Parsed lines and valid word marks are ordered. At identical timestamps the
// last cue wins, including an empty end mark in enhanced LRC.
export function cueIndexAt(cues: readonly { time: number }[], currentMs: number) {
  if (!Number.isFinite(currentMs)) return -1;
  let low = 0;
  let high = cues.length;
  while (low < high) {
    const mid = Math.floor((low + high) / 2);
    if (cues[mid].time <= currentMs) low = mid + 1;
    else high = mid;
  }
  return low - 1;
}

export function activeLyric(lines: TimedLyricLine[], currentMs: number): TimedLyricLine | undefined {
  return lines[cueIndexAt(lines, currentMs)];
}
