import {
  CHORD_TOKEN_RE,
  isValidChordToken,
  transposeChordSymbol,
  transposeKey,
} from "./chords.ts";

const graphemeSegmenter =
  typeof Intl !== "undefined" && "Segmenter" in Intl
    ? new Intl.Segmenter("en", { granularity: "grapheme" })
    : null;

export function splitWordIntoGraphemes(word: string): string[] {
  if (!word) return [];
  if (graphemeSegmenter) {
    return Array.from(graphemeSegmenter.segment(word), (s) => s.segment);
  }
  return Array.from(word);
}

export interface ParsedSlotKey {
  lineIdx: number;
  wordIdx: number;
  graphemeIdx: number | "end";
}

export function parseSlotKey(key: string): ParsedSlotKey | null {
  const parts = key.split(":");
  if (parts.length < 2 || parts.length > 3) return null;
  const lineIdx = Number.parseInt(parts[0], 10);
  const wordIdx = Number.parseInt(parts[1], 10);
  if (!Number.isFinite(lineIdx) || !Number.isFinite(wordIdx)) return null;

  if (parts.length === 2) {
    return { lineIdx, wordIdx, graphemeIdx: 0 };
  }
  if (parts[2] === "end") {
    return { lineIdx, wordIdx, graphemeIdx: "end" };
  }
  const gIdx = Number.parseInt(parts[2], 10);
  if (!Number.isFinite(gIdx) || gIdx < 0) return null;
  return { lineIdx, wordIdx, graphemeIdx: gIdx };
}

export function formatSlotKey(
  lineIdx: number,
  wordIdx: number,
  graphemeIdx: number | "end" = 0
): string {
  if (graphemeIdx === 0) return `${lineIdx}:${wordIdx}`;
  return `${lineIdx}:${wordIdx}:${graphemeIdx}`;
}

export interface WordChordEntry {
  slotKey: string;
  graphemeIdx: number | "end";
  chord: string;
}

export function getWordChords(
  chords: Record<string, string>,
  lineIdx: number,
  wordIdx: number,
  graphemeCount: number
): WordChordEntry[] {
  const entries: WordChordEntry[] = [];
  const prefix = `${lineIdx}:${wordIdx}`;

  for (const [key, chord] of Object.entries(chords)) {
    if (!chord) continue;
    if (key !== prefix && !key.startsWith(`${prefix}:`)) continue;
    const parsed = parseSlotKey(key);
    if (!parsed || parsed.lineIdx !== lineIdx || parsed.wordIdx !== wordIdx) {
      continue;
    }
    const clampedIdx: number | "end" =
      parsed.graphemeIdx === "end"
        ? "end"
        : Math.min(parsed.graphemeIdx, Math.max(0, graphemeCount - 1));
    entries.push({ slotKey: key, graphemeIdx: clampedIdx, chord });
  }

  entries.sort((a, b) => {
    const aPos = a.graphemeIdx === "end" ? Number.MAX_SAFE_INTEGER : a.graphemeIdx;
    const bPos = b.graphemeIdx === "end" ? Number.MAX_SAFE_INTEGER : b.graphemeIdx;
    return aPos - bPos;
  });

  return entries;
}

export function isChordLine(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed) return false;
  if (/[\u0900-\u097F]/.test(trimmed)) return false;
  const tokens = trimmed.split(/\s+/);
  return tokens.length > 0 && tokens.every((t) => CHORD_TOKEN_RE.test(t));
}

function getWordTokensWithPositions(
  line: string
): Array<{ word: string; index: number }> {
  const tokens: Array<{ word: string; index: number }> = [];
  const regex = /\S+/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(line)) !== null) {
    tokens.push({ word: match[0], index: match.index });
  }
  return tokens;
}

function getChordTokensWithPositions(
  line: string
): Array<{ chord: string; index: number }> {
  const tokens: Array<{ chord: string; index: number }> = [];
  const regex = /\S+/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(line)) !== null) {
    tokens.push({ chord: match[0], index: match.index });
  }
  return tokens;
}

/**
 * Parses inline bracketed chords anywhere inside lyric words, e.g.:
 * "[D]अर्द्ध निशामा [G]लिई सु[A7]सन्देश" or "आका[G]शमा" or "Christ[Am]mas[G]"
 */
function extractInlineBracketChords(
  line: string,
  lineIdx: number,
  chordsOut: Record<string, string>
): { cleanLine: string; foundInline: boolean } {
  const words = line.trim().split(/\s+/);
  const cleanWords: string[] = [];
  let foundInline = false;

  words.forEach((token, wordIdx) => {
    const bracketRe = /\[([^\]]+)\]/g;
    let match: RegExpExecArray | null;
    let lastIndex = 0;
    let cleanToken = "";
    const pendingChords: Array<{ chord: string; graphemeOffset: number }> = [];

    while ((match = bracketRe.exec(token)) !== null) {
      const candidate = match[1].trim();
      const textBefore = token.slice(lastIndex, match.index);
      if (isValidChordToken(candidate)) {
        foundInline = true;
        cleanToken += textBefore;
        const graphemeOffset = splitWordIntoGraphemes(cleanToken).length;
        pendingChords.push({ chord: candidate, graphemeOffset });
      } else {
        cleanToken += token.slice(lastIndex, bracketRe.lastIndex);
      }
      lastIndex = bracketRe.lastIndex;
    }

    cleanToken += token.slice(lastIndex);
    const totalGraphemes = splitWordIntoGraphemes(cleanToken).length;

    for (const item of pendingChords) {
      const gIdx: number | "end" =
        totalGraphemes > 0 && item.graphemeOffset >= totalGraphemes
          ? "end"
          : item.graphemeOffset;
      const slotKey = formatSlotKey(lineIdx, wordIdx, gIdx);
      chordsOut[slotKey] = item.chord;
    }

    cleanWords.push(cleanToken || "—");
  });

  return { cleanLine: cleanWords.join(" "), foundInline };
}

/**
 * Converts a chord-over-lyrics (or inline [Chord]word) text block into clean
 * lyric lines + a grapheme-aware "lineIndex:wordIndex[:graphemeIndex]" -> chord map.
 */
export function parseChordsAndLyrics(raw: string): {
  lyrics: string;
  chords: Record<string, string>;
} {
  const rawLines = raw.replace(/\r\n/g, "\n").trim().split("\n");
  const outLines: string[] = [];
  const chords: Record<string, string> = {};

  let pendingChordLine: string | null = null;

  for (const rawLine of rawLines) {
    const trimmed = rawLine.trim();

    if (!trimmed) {
      pendingChordLine = null;
      outLines.push("");
      continue;
    }

    if (isChordLine(rawLine)) {
      pendingChordLine = rawLine;
      continue;
    }

    // Normalize standalone section markers like "(Chorus)", "(Refrain)", "को:", "१:", "[Verse 1]"
    const sectionMatch = trimmed.match(
      /^(?:\((Chorus|Refrain|Verse \d+|Bridge)\)|(को:|१:|२:|३:|४:))$/i
    );
    if (sectionMatch) {
      pendingChordLine = null;
      const label = (sectionMatch[1] || sectionMatch[2]).replace(/:$/, "");
      outLines.push(`[${label}]`);
      continue;
    }

    if (/^\[[^\]\[]+\]$/.test(trimmed)) {
      const inner = trimmed.slice(1, -1).trim();
      if (!isValidChordToken(inner)) {
        pendingChordLine = null;
        outLines.push(trimmed);
        continue;
      }
    }

    const lineIdx = outLines.length;
    const { cleanLine, foundInline } = extractInlineBracketChords(
      trimmed,
      lineIdx,
      chords
    );
    outLines.push(cleanLine);

    if (pendingChordLine && !foundInline) {
      const chordTokens = getChordTokensWithPositions(pendingChordLine);
      const wordTokens = getWordTokensWithPositions(trimmed);
      const graphemeSlots: Array<{
        col: number;
        wordIdx: number;
        graphemeIdx: number | "end";
      }> = [];

      wordTokens.forEach(({ word, index: wordStart }, wordIdx) => {
        const graphemes = splitWordIntoGraphemes(word);
        let offset = 0;
        graphemes.forEach((g, gIdx) => {
          graphemeSlots.push({
            col: wordStart + offset,
            wordIdx,
            graphemeIdx: gIdx,
          });
          offset += g.length;
        });
        graphemeSlots.push({
          col: wordStart + offset,
          wordIdx,
          graphemeIdx: "end",
        });
      });

      const usedSlots = new Set<number>();

      for (const { chord, index } of chordTokens) {
        if (graphemeSlots.length === 0) break;
        let bestIdx = 0;
        let bestDist = Infinity;
        for (let i = 0; i < graphemeSlots.length; i++) {
          const dist = Math.abs(graphemeSlots[i].col - index);
          if (dist < bestDist) {
            bestDist = dist;
            bestIdx = i;
          }
        }
        while (usedSlots.has(bestIdx) && bestIdx + 1 < graphemeSlots.length) {
          bestIdx++;
        }
        usedSlots.add(bestIdx);
        const chosen = graphemeSlots[bestIdx];
        const slotKey = formatSlotKey(lineIdx, chosen.wordIdx, chosen.graphemeIdx);
        chords[slotKey] = chord;
      }
    }
    pendingChordLine = null;
  }

  return {
    lyrics: outLines.join("\n"),
    chords,
  };
}

function getGraphemeStringOffset(
  word: string,
  graphemeIdx: number | "end"
): number {
  if (graphemeIdx === "end") return word.length;
  const graphemes = splitWordIntoGraphemes(word);
  let offset = 0;
  for (let i = 0; i < Math.min(graphemeIdx, graphemes.length); i++) {
    offset += graphemes[i].length;
  }
  return offset;
}

function formatLyrics(
  lyrics: string,
  chords: Record<string, string>,
  includeChords: boolean
): string {
  const lines = lyrics.replace(/\r\n/g, "\n").split("\n");
  const formatted: string[] = [];

  lines.forEach((rawLine, lineIdx) => {
    const trimmed = rawLine.trim();
    if (!trimmed) {
      formatted.push("");
      return;
    }
    if (/^\[[^\]\[]+\]$/.test(trimmed)) {
      formatted.push(trimmed);
      return;
    }

    if (!includeChords) {
      formatted.push(trimmed);
      return;
    }

    const words = trimmed.split(/\s+/);
    let chordRow = "";
    let hasChord = false;
    let cursor = 0;

    words.forEach((word, wordIdx) => {
      const graphemes = splitWordIntoGraphemes(word);
      const wordChords = getWordChords(
        chords,
        lineIdx,
        wordIdx,
        graphemes.length
      );
      for (const entry of wordChords) {
        hasChord = true;
        const targetCol = cursor + getGraphemeStringOffset(word, entry.graphemeIdx);
        const spaces =
          chordRow.length === 0
            ? Math.max(0, targetCol)
            : Math.max(1, targetCol - chordRow.length);
        chordRow += " ".repeat(spaces) + entry.chord;
      }
      cursor += word.length + 1;
    });

    if (hasChord) {
      formatted.push(chordRow);
    }
    formatted.push(trimmed);
  });

  return formatted.join("\n");
}

export function formatLyricsWithChords(
  lyrics: string,
  chords: Record<string, string>
): string {
  return formatLyrics(lyrics, chords, true);
}

export function formatSongForCopy(
  title: string,
  lyrics: string,
  chords: Record<string, string>,
  includeChords: boolean
): string {
  return `${title}\n\n${formatLyrics(lyrics, chords, includeChords)}`;
}

/**
 * Losslessly serializes clean lyrics + grapheme chord map back into inline
 * bracket text (e.g. "[D]अर्द्ध [G]निशामा सु[A7]सन्देश") for the live Bracket Text editor.
 */
export function serializeToBracketText(
  lyrics: string,
  chords: Record<string, string>
): string {
  const lines = lyrics.replace(/\r\n/g, "\n").split("\n");
  return lines
    .map((rawLine, lineIdx) => {
      const trimmed = rawLine.trim();
      if (!trimmed) return "";
      if (/^\[[^\]\[]+\]$/.test(trimmed)) return trimmed;

      const words = trimmed.split(/\s+/);
      return words
        .map((word, wordIdx) => {
          const graphemes = splitWordIntoGraphemes(word);
          const entries = getWordChords(
            chords,
            lineIdx,
            wordIdx,
            graphemes.length
          );
          if (entries.length === 0) return word;

          const byIdx = new Map<number, string>();
          let endChord = "";
          for (const entry of entries) {
            if (entry.graphemeIdx === "end") endChord = entry.chord;
            else byIdx.set(entry.graphemeIdx, entry.chord);
          }

          let out = "";
          graphemes.forEach((g, gIdx) => {
            const c = byIdx.get(gIdx);
            if (c) out += `[${c}]`;
            out += g;
          });
          if (endChord) out += `[${endChord}]`;
          return out;
        })
        .join(" ");
    })
    .join("\n");
}

/**
 * Copies chord placements from one stanza's lyric lines onto another stanza's
 * lyric lines, mapping relative word & grapheme positions cleanly.
 */
export function copyStanzaChords(
  lyrics: string,
  chords: Record<string, string>,
  sourceLineIndices: number[],
  targetLineIndices: number[]
): Record<string, string> {
  const lines = lyrics.replace(/\r\n/g, "\n").split("\n");
  const isLyricLine = (idx: number) => {
    const trimmed = (lines[idx] || "").trim();
    return Boolean(trimmed) && !/^\[[^\]\[]+\]$/.test(trimmed);
  };

  const srcLyricLines = sourceLineIndices.filter(isLyricLine);
  const dstLyricLines = targetLineIndices.filter(isLyricLine);
  const dstSet = new Set(dstLyricLines);

  const nextChords: Record<string, string> = {};
  for (const [k, v] of Object.entries(chords)) {
    const parsed = parseSlotKey(k);
    if (!parsed || !dstSet.has(parsed.lineIdx)) {
      nextChords[k] = v;
    }
  }

  const pairCount = Math.min(srcLyricLines.length, dstLyricLines.length);
  for (let i = 0; i < pairCount; i++) {
    const srcIdx = srcLyricLines[i];
    const dstIdx = dstLyricLines[i];
    const srcWords = (lines[srcIdx] || "").trim().split(/\s+/).filter(Boolean);
    const dstWords = (lines[dstIdx] || "").trim().split(/\s+/).filter(Boolean);

    srcWords.forEach((srcWord, wordIdx) => {
      if (wordIdx >= dstWords.length) return;
      const srcGCount = splitWordIntoGraphemes(srcWord).length;
      const dstGCount = splitWordIntoGraphemes(dstWords[wordIdx]).length;
      const entries = getWordChords(chords, srcIdx, wordIdx, srcGCount);

      for (const entry of entries) {
        const mappedG: number | "end" =
          entry.graphemeIdx === "end"
            ? "end"
            : Math.min(entry.graphemeIdx, Math.max(0, dstGCount - 1));
        const key = formatSlotKey(dstIdx, wordIdx, mappedG);
        nextChords[key] = entry.chord;
      }
    });
  }

  return nextChords;
}

// ============================================================================
// NOTEPAD MODE HELPERS (free-form chords + spaces + inline notes, transposable)
// ============================================================================

const NOTE_PREFIX_RE = /^(?:note|cue|tip|tempo|dynamic|action)\s*:|^>>|^\/\//i;
const SECTION_CUE_PREFIX_RE = /^(?:intro|outro|bridge|interlude|ending|turnaround)\s*:/i;

export function isNoteLine(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed) return false;
  return NOTE_PREFIX_RE.test(trimmed);
}

/**
 * Recognizes a chord line that may also contain separators (-, |, •),
 * repeat markers (x2, 2x), intro/outro label, or parenthetical cues like "(hold)".
 */
export function isChordLineWithCues(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed) return false;
  if (isNoteLine(trimmed)) return false;
  if (/^\[[^\]\[]+\]$/.test(trimmed)) return false;
  if (isChordLine(trimmed)) return true;

  // Strip optional "Intro:" / "Outro:" prefix
  let rest = trimmed;
  if (SECTION_CUE_PREFIX_RE.test(rest)) {
    rest = rest.replace(SECTION_CUE_PREFIX_RE, "").trim();
    if (!rest) return false;
  }

  // Avoid confusing Devanagari lyric lines with chord lines
  if (/[\u0900-\u097F]/.test(rest)) return false;

  // Strip parenthetical cues like (hold), (softly), (x2)
  const withoutParens = rest.replace(/\([^)]*\)/g, " ").trim();
  const tokens = withoutParens.split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return false;

  let chordCount = 0;
  for (const tok of tokens) {
    if (isValidChordToken(tok)) {
      chordCount++;
      continue;
    }
    if (/^(?:[-–—|/•.,:]+|\d+x|x\d+|×\d+|nc|n\.c\.|tacet)$/i.test(tok)) {
      continue;
    }
    return false;
  }

  return chordCount >= 1;
}

export function hasEmbeddedChordLines(lyrics: string): boolean {
  if (!lyrics) return false;
  const lines = lyrics.replace(/\r\n/g, "\n").split("\n");
  return lines.some((line) => isChordLineWithCues(line) || isNoteLine(line));
}

/**
 * Transposes chord tokens inside a Notepad chord line while compensating
 * trailing whitespace so following chords stay aligned over their lyrics.
 * Parenthetical notes like "(hold)" or "(softly)" are left untouched.
 */
export function transposeNotepadLine(
  line: string,
  semitones: number,
  targetKey?: string
): string {
  if (semitones % 12 === 0) return line;
  if (!isChordLineWithCues(line)) return line;

  // Keep parenthetical cues untouched by splitting on (...)
  const segments = line.split(/(\([^)]*\))/g);
  let carryDelta = 0;

  return segments
    .map((seg) => {
      if (seg.startsWith("(") && seg.endsWith(")")) {
        return seg;
      }
      // Match optional leading prefix + chord token + following whitespace
      return seg.replace(
        /(\S+)([ \t]*)/g,
        (fullMatch, token: string, ws: string) => {
          // Handle section prefix like "Intro:" without touching it
          if (SECTION_CUE_PREFIX_RE.test(token)) {
            return fullMatch;
          }
          if (!isValidChordToken(token)) {
            return fullMatch;
          }
          const nextChord = transposeChordSymbol(token, semitones, targetKey);
          const lengthDiff = nextChord.length - token.length;
          let adjustedWs = ws;
          if (ws.length > 0) {
            const targetLen = Math.max(1, ws.length - lengthDiff - carryDelta);
            carryDelta = (ws.length - lengthDiff - carryDelta) < 1
              ? 1 - (ws.length - lengthDiff - carryDelta)
              : 0;
            adjustedWs = " ".repeat(targetLen);
          } else {
            carryDelta += lengthDiff;
          }
          return `${nextChord}${adjustedWs}`;
        }
      );
    })
    .join("");
}

export function transposeNotepadLyrics(
  lyrics: string,
  semitones: number,
  originalKey: string
): string {
  if (semitones % 12 === 0) return lyrics;
  const targetKey = transposeKey(originalKey, semitones);
  return lyrics
    .replace(/\r\n/g, "\n")
    .split("\n")
    .map((line) => transposeNotepadLine(line, semitones, targetKey))
    .join("\n");
}

export function stripChordLines(lyrics: string): string {
  return lyrics
    .replace(/\r\n/g, "\n")
    .split("\n")
    .filter((line) => !isChordLineWithCues(line))
    .join("\n");
}
