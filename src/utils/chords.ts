const NOTES_SHARP = [
  "C",
  "C#",
  "D",
  "D#",
  "E",
  "F",
  "F#",
  "G",
  "G#",
  "A",
  "A#",
  "B",
] as const;

const NOTES_FLAT = [
  "C",
  "Db",
  "D",
  "Eb",
  "E",
  "F",
  "Gb",
  "G",
  "Ab",
  "A",
  "Bb",
  "B",
] as const;

const NOTE_TO_INDEX: Record<string, number> = {
  C: 0,
  "B#": 0,
  "C#": 1,
  Db: 1,
  D: 2,
  "D#": 3,
  Eb: 3,
  E: 4,
  Fb: 4,
  F: 5,
  "E#": 5,
  "F#": 6,
  Gb: 6,
  G: 7,
  "G#": 8,
  Ab: 8,
  A: 9,
  "A#": 10,
  Bb: 10,
  B: 11,
  Cb: 11,
};

const FLAT_KEYS = new Set([
  "F",
  "Bb",
  "Eb",
  "Ab",
  "Db",
  "Gb",
  "Dm",
  "Gm",
  "Cm",
  "Fm",
  "Bbm",
  "Ebm",
]);

export const CHORD_TOKEN_RE =
  /^[A-G][#b]?(?:maj|min|m|dim|aug|sus|add)?(?:[0-9]{1,2})?(?:(?:maj|min|m|dim|aug|sus|add)[0-9]{0,2}|[b#][0-9])*?(?:\/[A-G][#b]?)?$/;

export function isValidChordToken(token: string): boolean {
  const trimmed = token.trim();
  if (!trimmed) return false;
  return CHORD_TOKEN_RE.test(trimmed);
}

function normalizeSemitoneIndex(note: string): number {
  return NOTE_TO_INDEX[note] ?? -1;
}

function spellNote(index: number, preferFlats: boolean): string {
  const norm = ((index % 12) + 12) % 12;
  return preferFlats ? NOTES_FLAT[norm] : NOTES_SHARP[norm];
}

export type AccidentalPreference = "auto" | "sharp" | "flat";

const MAJOR_KEYS = [
  "C",
  "Db",
  "D",
  "Eb",
  "E",
  "F",
  "F#",
  "G",
  "Ab",
  "A",
  "Bb",
  "B",
] as const;

const MINOR_KEYS = [
  "Am",
  "Bbm",
  "Bm",
  "Cm",
  "C#m",
  "Dm",
  "Ebm",
  "Em",
  "Fm",
  "F#m",
  "Gm",
  "G#m",
] as const;

export function getAllKeysForMode(isMinor: boolean): string[] {
  return [...(isMinor ? MINOR_KEYS : MAJOR_KEYS)];
}

export function isMinorKey(key: string): boolean {
  const cleaned = key.trim().split("/")[0] || "";
  const match = cleaned.match(/^[A-G][#b]?(m?)(.*)$/);
  if (!match) return false;
  return match[1] === "m" && !match[2].startsWith("aj");
}

export function getSemitoneDiff(fromKey: string, toKey: string): number {
  const fromMatch = fromKey.trim().match(/^([A-G][#b]?)/);
  const toMatch = toKey.trim().match(/^([A-G][#b]?)/);
  if (!fromMatch || !toMatch) return 0;
  const fromIdx = normalizeSemitoneIndex(fromMatch[1]);
  const toIdx = normalizeSemitoneIndex(toMatch[1]);
  if (fromIdx === -1 || toIdx === -1) return 0;
  let diff = ((toIdx - fromIdx) % 12 + 12) % 12;
  if (diff > 6) diff -= 12;
  return diff;
}

export function computeEffectiveTranspose(
  userTranspose: number,
  capoFret: number
): number {
  return userTranspose - Math.max(0, capoFret);
}

export function shouldPreferFlatsForKey(key: string): boolean {
  const cleaned = key.trim().split("/")[0] || "";
  if (!cleaned) return false;
  const match = cleaned.match(/^([A-G][#b]?)(m?)/);
  if (!match) return false;
  const normalized = `${match[1]}${match[2]}`;
  return FLAT_KEYS.has(normalized);
}

function resolvePreferFlats(
  accidentalPref: AccidentalPreference,
  autoPreferFlats: boolean
): boolean {
  if (accidentalPref === "flat") return true;
  if (accidentalPref === "sharp") return false;
  return autoPreferFlats;
}

export function transposeKey(
  key: string,
  semitones: number,
  accidentalPref: AccidentalPreference = "auto"
): string {
  const trimmed = key.trim();
  if (!trimmed) return key;
  if (semitones % 12 === 0 && accidentalPref === "auto") return key;

  const match = trimmed.match(/^([A-G][#b]?)(.*)$/);
  if (!match) return key;
  const idx = normalizeSemitoneIndex(match[1]);
  if (idx === -1) return key;
  const nextIdx = ((idx + semitones) % 12 + 12) % 12;

  const sharpCandidate = `${NOTES_SHARP[nextIdx]}${
    match[2].startsWith("m") && !match[2].startsWith("maj") ? "m" : ""
  }`;
  const flatCandidate = `${NOTES_FLAT[nextIdx]}${
    match[2].startsWith("m") && !match[2].startsWith("maj") ? "m" : ""
  }`;
  const autoFlats =
    FLAT_KEYS.has(flatCandidate) ||
    (!sharpCandidate.includes("#") && match[1].includes("b"));
  const preferFlats = resolvePreferFlats(accidentalPref, autoFlats);
  return `${spellNote(nextIdx, preferFlats)}${match[2]}`;
}

export function transposeChordSymbol(
  chord: string,
  semitones: number,
  targetKey?: string,
  accidentalPref: AccidentalPreference = "auto"
): string {
  const trimmed = chord.trim();
  if (!trimmed) return trimmed;
  if (semitones % 12 === 0 && accidentalPref === "auto") return trimmed;

  const match = trimmed.match(/^([A-G][#b]?)(.*?)(?:\/([A-G][#b]?))?$/);
  if (!match) return trimmed;

  const [, root, quality, bass] = match;
  const rootIdx = normalizeSemitoneIndex(root);
  if (rootIdx === -1) return trimmed;

  const autoFlats = targetKey
    ? shouldPreferFlatsForKey(targetKey)
    : root.includes("b");
  const preferFlats = resolvePreferFlats(accidentalPref, autoFlats);

  const nextRoot = spellNote(rootIdx + semitones, preferFlats);
  let nextBass = "";
  if (bass) {
    const bassIdx = normalizeSemitoneIndex(bass);
    nextBass =
      bassIdx === -1
        ? `/${bass}`
        : `/${spellNote(bassIdx + semitones, preferFlats)}`;
  }

  return `${nextRoot}${quality}${nextBass}`;
}

export function transposeChordsMap(
  chords: Record<string, string>,
  semitones: number,
  originalKey: string,
  accidentalPref: AccidentalPreference = "auto"
): { key: string; chords: Record<string, string> } {
  if (semitones % 12 === 0 && accidentalPref === "auto") {
    return { key: originalKey, chords };
  }
  const nextKey = transposeKey(originalKey, semitones, accidentalPref);
  const nextChords: Record<string, string> = {};
  for (const [slot, symbol] of Object.entries(chords)) {
    nextChords[slot] = transposeChordSymbol(
      symbol,
      semitones,
      nextKey,
      accidentalPref
    );
  }
  return { key: nextKey, chords: nextChords };
}

export function getDiatonicChordsForKey(key: string): string[] {
  const fallback = ["G", "C", "D", "Em", "Am", "D7", "F", "A"];
  const trimmed = key.trim();
  if (!trimmed) return fallback;

  const match = trimmed.match(/^([A-G][#b]?)(m?)/);
  if (!match) return fallback;

  const rootIdx = normalizeSemitoneIndex(match[1]);
  if (rootIdx === -1) return fallback;

  const isMinor = match[2] === "m";
  const preferFlats = shouldPreferFlatsForKey(trimmed);

  if (isMinor) {
    const intervals = [0, 3, 5, 7, 8, 10];
    const qualities = ["m", "", "m", "m", "", ""];
    const chords = intervals.map(
      (step, i) => `${spellNote(rootIdx + step, preferFlats)}${qualities[i]}`
    );
    // Add harmonic minor dominant V7 (e.g., E7 in Am)
    const v7 = `${spellNote(rootIdx + 7, preferFlats)}7`;
    return [chords[0], chords[1], chords[2], chords[3], v7, chords[4], chords[5]];
  }

  // Major key: I, ii, iii, IV, V, V7, vi, Isus4
  const I = spellNote(rootIdx, preferFlats);
  const ii = `${spellNote(rootIdx + 2, preferFlats)}m`;
  const iii = `${spellNote(rootIdx + 4, preferFlats)}m`;
  const IV = spellNote(rootIdx + 5, preferFlats);
  const V = spellNote(rootIdx + 7, preferFlats);
  const V7 = `${V}7`;
  const vi = `${spellNote(rootIdx + 9, preferFlats)}m`;
  const Isus4 = `${I}sus4`;
  return [I, ii, iii, IV, V, V7, vi, Isus4];
}
