import test from "node:test";
import assert from "node:assert/strict";
import {
  getDiatonicChordsForKey,
  isValidChordToken,
  transposeChordSymbol,
  transposeChordsMap,
  transposeKey,
} from "../src/utils/chords.ts";
import {
  formatSlotKey,
  formatSongForCopy,
  getWordChords,
  isChordLine,
  parseChordsAndLyrics,
  parseSlotKey,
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
