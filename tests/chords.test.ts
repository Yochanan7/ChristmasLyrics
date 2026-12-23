import test from "node:test";
import assert from "node:assert/strict";
import {
  computeEffectiveTranspose,
  getAllKeysForMode,
  getDiatonicChordsForKey,
  getSemitoneDiff,
  isMinorKey,
  isValidChordToken,
  transposeChordSymbol,
  transposeChordsMap,
  transposeKey,
} from "../src/utils/chords.ts";
import {
  copyStanzaChords,
  formatSlotKey,
  formatSongForCopy,
  getWordChords,
  isChordLine,
  parseChordsAndLyrics,
  parseSlotKey,
  serializeToBracketText,
  splitWordIntoGraphemes,
} from "../src/utils/chordParser.ts";

test("validates standard and extended chord symbols", () => {
  assert.equal(isValidChordToken("G"), true);
  assert.equal(isValidChordToken("F#m7"), true);
  assert.equal(isValidChordToken("Bbmaj7"), true);
  assert.equal(isValidChordToken("Dsus4"), true);
  assert.equal(isValidChordToken("Cadd9"), true);
  assert.equal(isValidChordToken("D/F#"), true);
  assert.equal(isValidChordToken("Em7b5"), true);
  assert.equal(isValidChordToken("Christmas"), false);
  assert.equal(isValidChordToken("अर्द्ध"), false);
});

test("transposes keys and chords including mid-word and end slots", () => {
  assert.equal(transposeKey("D", 2), "E");
  assert.equal(transposeKey("E", 1), "F");
  assert.equal(transposeChordSymbol("D/F#", 2, "E"), "E/G#");
  assert.equal(transposeChordSymbol("A7", 3, "F"), "C7");
  assert.equal(transposeChordSymbol("Gm7", -2, "F"), "Fm7");
  assert.equal(transposeChordSymbol("C", -2, "Bb"), "Bb");

  const mapped = transposeChordsMap(
    { "1:0": "D", "1:0:2": "F#m", "1:1:end": "A7" },
    2,
    "D"
  );
  assert.equal(mapped.key, "E");
  assert.deepEqual(mapped.chords, {
    "1:0": "E",
    "1:0:2": "G#m",
    "1:1:end": "B7",
  });
});

test("generates diatonic palette for major and minor keys", () => {
  assert.deepEqual(getDiatonicChordsForKey("G"), [
    "G",
    "Am",
    "Bm",
    "C",
    "D",
    "D7",
    "Em",
    "Gsus4",
  ]);
  assert.deepEqual(getDiatonicChordsForKey("Am"), [
    "Am",
    "C",
    "Dm",
    "Em",
    "E7",
    "F",
    "G",
  ]);
});

test("splits Devanagari and Latin words into visual grapheme clusters", () => {
  assert.deepEqual(splitWordIntoGraphemes("आकाशमा"), ["आ", "का", "श", "मा"]);
  assert.deepEqual(splitWordIntoGraphemes("सन्देश"), ["स", "न्दे", "श"]);
  assert.deepEqual(splitWordIntoGraphemes("Christmas"), [
    "C",
    "h",
    "r",
    "i",
    "s",
    "t",
    "m",
    "a",
    "s",
  ]);
});

test("parses and formats slot keys backwards-compatibly", () => {
  assert.deepEqual(parseSlotKey("2:3"), {
    lineIdx: 2,
    wordIdx: 3,
    graphemeIdx: 0,
  });
  assert.deepEqual(parseSlotKey("2:3:4"), {
    lineIdx: 2,
    wordIdx: 3,
    graphemeIdx: 4,
  });
  assert.deepEqual(parseSlotKey("2:3:end"), {
    lineIdx: 2,
    wordIdx: 3,
    graphemeIdx: "end",
  });
  assert.equal(formatSlotKey(2, 3, 0), "2:3");
  assert.equal(formatSlotKey(2, 3, 2), "2:3:2");
  assert.equal(formatSlotKey(2, 3, "end"), "2:3:end");
});

test("parses chord-above-lyrics and inline mid-word / end-of-word bracket chords", () => {
  assert.equal(isChordLine("D    G   A7"), true);
  assert.equal(isChordLine("अर्द्ध निशामा लिई"), false);

  const above = parseChordsAndLyrics(`
G    D  G
हेरन आकाशमा ताराको
`);
  assert.equal(above.lyrics, "हेरन आकाशमा ताराको");
  assert.equal(above.chords["0:0"], "G");
  assert.equal(above.chords["0:1"], "D");
  assert.equal(above.chords["0:1:2"], "G");

  const inline = parseChordsAndLyrics(
    `[G]हेरन सु[D]सन्देश[A7]`
  );
  assert.equal(inline.lyrics, "हेरन सुसन्देश");
  assert.deepEqual(inline.chords, {
    "0:0": "G",
    "0:1:1": "D",
    "0:1:end": "A7",
  });

  const wordEntries = getWordChords(inline.chords, 0, 1, 3);
  assert.deepEqual(wordEntries, [
    { slotKey: "0:1:1", graphemeIdx: 1, chord: "D" },
    { slotKey: "0:1:end", graphemeIdx: "end", chord: "A7" },
  ]);

  const copiedWithChords = formatSongForCopy(
    "Test Song",
    inline.lyrics,
    inline.chords,
    true
  );
  assert.match(copiedWithChords, /G/);
  assert.match(copiedWithChords, /D/);
  assert.match(copiedWithChords, /A7/);
  const copiedNoChords = formatSongForCopy(
    "Test Song",
    inline.lyrics,
    inline.chords,
    false
  );
  assert.equal(copiedNoChords, "Test Song\n\nहेरन सुसन्देश");
});

test("computes direct key diff, capo shapes, and accidental spelling overrides", () => {
  assert.equal(getAllKeysForMode(false).length, 12);
  assert.equal(getAllKeysForMode(true).length, 12);
  assert.equal(isMinorKey("Am"), true);
  assert.equal(isMinorKey("Amaj7"), false);
  assert.equal(getSemitoneDiff("D", "G"), 5);
  assert.equal(getSemitoneDiff("C", "B"), -1);
  assert.equal(computeEffectiveTranspose(0, 2), -2);
  assert.equal(computeEffectiveTranspose(3, 2), 1);

  assert.equal(transposeKey("Bb", 0, "sharp"), "A#");
  assert.equal(transposeKey("A#", 0, "flat"), "Bb");
  assert.equal(transposeChordSymbol("Bb", 0, "Bb", "sharp"), "A#");
  assert.equal(transposeChordSymbol("F#m", 0, "F#m", "flat"), "Gbm");
  const respelled = transposeChordsMap(
    { "0:0": "E", "0:1": "A", "0:2": "B" },
    -2,
    "E",
    "flat"
  );
  assert.equal(respelled.key, "D");
  assert.deepEqual(respelled.chords, {
    "0:0": "D",
    "0:1": "G",
    "0:2": "A",
  });
});

test("round-trips bracket serialization and copies stanza chords", () => {
  const original = `[Chorus]\n[D]अर्द्ध [G]निशामा सु[A7]सन्देश[D]`;
  const parsed = parseChordsAndLyrics(original);
  const serialized = serializeToBracketText(parsed.lyrics, parsed.chords);
  assert.equal(serialized, original);

  const multiVerse = [
    "[1]",
    "Durdasha yo sab",
    "Paapko bhaarle manav",
    "",
    "[2]",
    "Ishwar ra manav",
    "Paapi manavko paap",
  ].join("\n");
  const sourceChords = { "1:0": "D", "1:2": "A", "2:0": "G", "2:2:end": "D" };
  const copied = copyStanzaChords(multiVerse, sourceChords, [0, 1, 2], [4, 5, 6]);
  assert.equal(copied["5:0"], "D");
  assert.equal(copied["5:2"], "A");
  assert.equal(copied["6:0"], "G");
  assert.equal(copied["6:2:end"], "D");
});
