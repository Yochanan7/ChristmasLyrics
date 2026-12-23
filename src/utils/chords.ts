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

export function shouldPreferFlatsForKey(key: string): boolean {
  const cleaned = key.trim().split("/")[0] || "";
  if (!cleaned) return false;
  const match = cleaned.match(/^([A-G][#b]?)(m?)/);
  if (!match) return false;
  const normalized = `${match[1]}${match[2]}`;
  return FLAT_KEYS.has(normalized);
}

export function transposeKey(key: string, semitones: number): string {
  if (!key.trim() || semitones % 12 === 0) return key;
  const match = key.trim().match(/^([A-G][#b]?)(.*)$/);
  if (!match) return key;
  const idx = normalizeSemitoneIndex(match[1]);
  if (idx === -1) return key;
  const nextIdx = ((idx + semitones) % 12 + 12) % 12;
  // Choose flat spelling when natural for standard keys (F, Bb, Eb, Ab, Db, Gb)
  const sharpCandidate = `${NOTES_SHARP[nextIdx]}${match[2].startsWith("m") && !match[2].startsWith("maj") ? "m" : ""}`;
  const flatCandidate = `${NOTES_FLAT[nextIdx]}${match[2].startsWith("m") && !match[2].startsWith("maj") ? "m" : ""}`;
  const preferFlats =
    FLAT_KEYS.has(flatCandidate) ||
    (!sharpCandidate.includes("#") && match[1].includes("b"));
  return `${spellNote(nextIdx, preferFlats)}${match[2]}`;
}

export function transposeChordSymbol(
  chord: string,
  semitones: number,
  targetKey?: string
): string {
  const trimmed = chord.trim();
  if (!trimmed || semitones % 12 === 0) return trimmed;

  const match = trimmed.match(/^([A-G][#b]?)(.*?)(?:\/([A-G][#b]?))?$/);
  if (!match) return trimmed;

  const [, root, quality, bass] = match;
  const rootIdx = normalizeSemitoneIndex(root);
  if (rootIdx === -1) return trimmed;

  const preferFlats = targetKey
    ? shouldPreferFlatsForKey(targetKey)
    : root.includes("b");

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
  originalKey: string
): { key: string; chords: Record<string, string> } {
  if (semitones % 12 === 0) {
    return { key: originalKey, chords };
  }
  const nextKey = transposeKey(originalKey, semitones);
  const nextChords: Record<string, string> = {};
  for (const [slot, symbol] of Object.entries(chords)) {
    nextChords[slot] = transposeChordSymbol(symbol, semitones, nextKey);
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
