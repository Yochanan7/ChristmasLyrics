import React, { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { Song } from "../types";
import { getDiatonicChordsForKey } from "../utils/chords";
import {
  formatSlotKey,
  getWordChords,
  parseSlotKey,
  splitWordIntoGraphemes,
} from "../utils/chordParser";

interface EditableChordSheetProps {
  song: Song;
  displayKey: string;
  displayChords: Record<string, string>;
  showChords: boolean;
  editMode: boolean;
  columns: 1 | 2;
  lyricSize: number;
  chordSize: number;
  onUpdateChord: (slotKey: string, value: string) => void;
  onMoveChord: (fromSlotKey: string, toSlotKey: string, chord: string) => void;
}

const QUICK_SYMBOLS = ["#", "b", "m", "7", "maj7", "sus4", "/"];

interface ActiveWordInfo {
  lineIdx: number;
  wordIdx: number;
  word: string;
  graphemes: string[];
}

export const EditableChordSheet: React.FC<EditableChordSheetProps> = ({
  song,
  displayKey,
  displayChords,
  showChords,
  editMode,
  columns,
  lyricSize,
  chordSize,
  onUpdateChord,
  onMoveChord,
}) => {
  const [editingSlot, setEditingSlot] = useState<string | null>(null);
  const [draftChord, setDraftChord] = useState("");
  const inputRef = useRef<HTMLInputElement | null>(null);
  const sheetRef = useRef<HTMLDivElement | null>(null);

  const diatonicPalette = useMemo(
    () => getDiatonicChordsForKey(displayKey || song.key),
    [displayKey, song.key]
  );

  useEffect(() => {
    setEditingSlot(null);
    setDraftChord("");
  }, [song.id, editMode]);

  useEffect(() => {
    if (editingSlot && inputRef.current) {
      inputRef.current.focus();
      inputRef.current.select();
    }
  }, [editingSlot]);

  const lines = useMemo(
    () => song.lyrics.replace(/\r\n/g, "\n").split("\n"),
    [song.lyrics]
  );

  const activeWordInfo = useMemo<ActiveWordInfo | null>(() => {
    if (!editingSlot) return null;
    const parsed = parseSlotKey(editingSlot);
    if (!parsed) return null;
    const lineText = (lines[parsed.lineIdx] || "").trim();
    if (!lineText || /^\[.+\]$/.test(lineText)) return null;
    const words = lineText.split(/\s+/);
    const word = words[parsed.wordIdx];
    if (!word) return null;
    return {
      lineIdx: parsed.lineIdx,
      wordIdx: parsed.wordIdx,
      word,
      graphemes: splitWordIntoGraphemes(word),
    };
  }, [editingSlot, lines]);

  const activeParsed = useMemo(
    () => (editingSlot ? parseSlotKey(editingSlot) : null),
    [editingSlot]
  );

  const startEditingSlot = (slotKey: string) => {
    if (!editMode) return;
    setEditingSlot(slotKey);
    setDraftChord(song.chords[slotKey] || "");
  };

  const handleWordClick = (
    lineIdx: number,
    wordIdx: number,
    graphemes: string[]
  ) => {
    if (!editMode) return;
    // If word already has a chord and user taps the word container, open the first chord's slot; otherwise start at grapheme 0
    const existing = getWordChords(
      song.chords,
      lineIdx,
      wordIdx,
      graphemes.length
    );
    const targetSlot =
      existing.length > 0
        ? existing[0].slotKey
        : formatSlotKey(lineIdx, wordIdx, 0);
    startEditingSlot(targetSlot);
  };

  const commitEditing = (moveWordDir = 0, explicitValue?: string) => {
    if (!editingSlot) return;
    const currentKey = editingSlot;
    const val = (
      explicitValue !== undefined ? explicitValue : draftChord
    ).trim();
    onUpdateChord(currentKey, val);

    if (moveWordDir !== 0 && sheetRef.current) {
      const parsed = parseSlotKey(currentKey);
      const wordEls = Array.from(
        sheetRef.current.querySelectorAll<HTMLElement>("[data-word-key]")
      );
      const currentWordKey = parsed
        ? `${parsed.lineIdx}:${parsed.wordIdx}`
        : "";
      const idx = wordEls.findIndex(
        (el) => el.dataset.wordKey === currentWordKey
      );
      const nextEl = wordEls[idx + moveWordDir];
      if (nextEl?.dataset.wordKey) {
        const [nLineStr, nWordStr] = nextEl.dataset.wordKey.split(":");
        const nLine = Number.parseInt(nLineStr, 10);
        const nWord = Number.parseInt(nWordStr, 10);
        const nextSlot = formatSlotKey(nLine, nWord, 0);
        setEditingSlot(nextSlot);
        setDraftChord(song.chords[nextSlot] || "");
        return;
      }
    }
    setEditingSlot(null);
  };

  const nudgeSlot = (dir: -1 | 1) => {
    if (!editingSlot || !activeWordInfo || !activeParsed) return;
    const positions: Array<number | "end"> = [
      ...activeWordInfo.graphemes.map((_, idx) => idx),
      "end",
    ];
    const currentPosIdx = positions.indexOf(activeParsed.graphemeIdx);
    if (currentPosIdx === -1) return;
    const targetPosIdx = currentPosIdx + dir;
    if (targetPosIdx < 0 || targetPosIdx >= positions.length) return;

    const targetSlot = formatSlotKey(
      activeWordInfo.lineIdx,
      activeWordInfo.wordIdx,
      positions[targetPosIdx]
    );
    const chordToMove = (
      draftChord.trim() ||
      song.chords[editingSlot] ||
      ""
    ).trim();

    if (chordToMove) {
      onMoveChord(editingSlot, targetSlot, chordToMove);
    }
    setEditingSlot(targetSlot);
    setDraftChord(chordToMove || song.chords[targetSlot] || "");
  };

  const insertSymbol = (sym: string) => {
    const el = inputRef.current;
    if (!el || !editingSlot) return;
    const start = el.selectionStart ?? draftChord.length;
    const end = el.selectionEnd ?? draftChord.length;
    const nextVal = draftChord.slice(0, start) + sym + draftChord.slice(end);
    setDraftChord(nextVal);
    requestAnimationFrame(() => {
      el.focus();
      const pos = start + sym.length;
      el.setSelectionRange(pos, pos);
    });
  };

  const stanzas: Array<Array<{ lineIdx: number; text: string }>> = [];
  let currentStanza: Array<{ lineIdx: number; text: string }> = [];

  lines.forEach((rawLine, lineIdx) => {
    const trimmed = rawLine.trim();
    if (!trimmed) {
      if (currentStanza.length > 0) {
        stanzas.push(currentStanza);
        currentStanza = [];
      }
    } else {
      currentStanza.push({ lineIdx, text: trimmed });
    }
  });
  if (currentStanza.length > 0) {
    stanzas.push(currentStanza);
  }

  return (
    <>
      {showChords && editMode && (
        <div className="paper-edit-bar">
          <div className="paper-edit-row">
            <span className="paper-edit-hint">
              Tap any word or letter to place a chord anywhere (start, middle,
              end).
            </span>
          </div>

          {activeWordInfo && editingSlot && (
            <div className="word-position-panel">
              <div className="grapheme-picker" aria-label="Choose letter position">
                <span className="palette-label">Letter:</span>
                {activeWordInfo.graphemes.map((g, gIdx) => {
                  const gSlot = formatSlotKey(
                    activeWordInfo.lineIdx,
                    activeWordInfo.wordIdx,
                    gIdx
                  );
                  const hasChord = Boolean(song.chords[gSlot]);
                  const isActive = editingSlot === gSlot;
                  return (
                    <button
                      key={gIdx}
                      type="button"
                      className={`grapheme-pick-btn ${
                        isActive ? "active" : ""
                      } ${hasChord ? "has-chord" : ""}`}
                      onPointerDown={(e) => e.preventDefault()}
                      onClick={() => startEditingSlot(gSlot)}
                    >
                      <span className="gp-char">{g}</span>
                      {hasChord && (
                        <span className="gp-chord">{song.chords[gSlot]}</span>
                      )}
                    </button>
                  );
                })}
                {(() => {
                  const endSlot = formatSlotKey(
                    activeWordInfo.lineIdx,
                    activeWordInfo.wordIdx,
                    "end"
                  );
                  const hasEndChord = Boolean(song.chords[endSlot]);
                  const isEndActive = editingSlot === endSlot;
                  return (
                    <button
                      type="button"
                      className={`grapheme-pick-btn end-btn ${
                        isEndActive ? "active" : ""
                      } ${hasEndChord ? "has-chord" : ""}`}
                      onPointerDown={(e) => e.preventDefault()}
                      onClick={() => startEditingSlot(endSlot)}
                      title="Place chord at the end of this word"
                    >
                      <span className="gp-char">End</span>
                      {hasEndChord && (
                        <span className="gp-chord">{song.chords[endSlot]}</span>
                      )}
                    </button>
                  );
                })()}
              </div>

              <div className="active-chord-controls">
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onPointerDown={(e) => e.preventDefault()}
                  onClick={() => nudgeSlot(-1)}
                  disabled={activeParsed?.graphemeIdx === 0}
                  title="Move chord 1 letter left"
                >
                  <ArrowLeft size={14} />
                </button>
                <input
                  ref={inputRef}
                  type="text"
                  className="chord-input-bar"
                  value={draftChord}
                  maxLength={16}
                  autoComplete="off"
                  autoCorrect="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  inputMode="text"
                  placeholder="Chord..."
                  aria-label="Chord symbol"
                  onChange={(e) => setDraftChord(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      commitEditing(0);
                    } else if (e.key === "Escape") {
                      e.preventDefault();
                      setEditingSlot(null);
                    } else if (e.key === "Tab") {
                      e.preventDefault();
                      commitEditing(e.shiftKey ? -1 : 1);
                    }
                  }}
                />
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onPointerDown={(e) => e.preventDefault()}
                  onClick={() => nudgeSlot(1)}
                  disabled={activeParsed?.graphemeIdx === "end"}
                  title="Move chord 1 letter right"
                >
                  <ArrowRight size={14} />
                </button>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onPointerDown={(e) => e.preventDefault()}
                  onClick={() => commitEditing(0)}
                >
                  Set
                </button>
              </div>
            </div>
          )}

          <div className="paper-edit-row">
            <div className="palette-group" aria-label="Key chord palette">
              <span className="palette-label">
                {song.key ? `${song.key} Chords:` : "Quick Chords:"}
              </span>
              {diatonicPalette.map((chord) => (
                <button
                  key={chord}
                  type="button"
                  className="sym-btn palette-btn"
                  disabled={!editingSlot}
                  onPointerDown={(e) => e.preventDefault()}
                  onClick={() => {
                    if (!editingSlot) return;
                    commitEditing(1, chord);
                  }}
                  title={
                    editingSlot
                      ? `Place ${chord} and move to next word`
                      : "Tap a word first"
                  }
                >
                  {chord}
                </button>
              ))}
            </div>

            <div className="quick-symbols" aria-label="Quick chord modifiers">
              {QUICK_SYMBOLS.map((sym) => (
                <button
                  key={sym}
                  type="button"
                  className="sym-btn"
                  disabled={!editingSlot}
                  onPointerDown={(e) => e.preventDefault()}
                  onClick={() => insertSymbol(sym)}
                >
                  {sym}
                </button>
              ))}
              <button
                type="button"
                className="sym-btn danger"
                disabled={!editingSlot}
                onPointerDown={(e) => e.preventDefault()}
                onClick={() => {
                  if (!editingSlot) return;
                  onUpdateChord(editingSlot, "");
                  setDraftChord("");
                }}
              >
                Clear
              </button>
            </div>
          </div>
        </div>
      )}

      <div
        ref={sheetRef}
        className={`sheet-body cols-${columns} ${
          showChords && editMode ? "edit-mode" : ""
        }`}
        style={
          {
            "--lyric-size": `${lyricSize}px`,
            "--chord-size": `${chordSize}px`,
          } as React.CSSProperties
        }
      >
        {stanzas.map((stanza, sIdx) => (
          <div key={sIdx} className="stanza-block">
            {stanza.map(({ lineIdx, text }) => {
              if (/^\[.+\]$/.test(text)) {
                return (
                  <div key={lineIdx} className="section-heading">
                    {text.slice(1, -1)}
                  </div>
                );
              }

              const words = text.split(/\s+/);
              const chordsSource = editMode ? song.chords : displayChords;
              const lineHasChords = words.some((word, wIdx) => {
                const gCount = splitWordIntoGraphemes(word).length;
                return getWordChords(chordsSource, lineIdx, wIdx, gCount).length > 0;
              });
              const reserveChordSpace =
                showChords && (editMode || lineHasChords);

              return (
                <div
                  key={lineIdx}
                  className={`lyric-line ${
                    reserveChordSpace ? "has-chord-space" : "lyrics-only-line"
                  }`}
                >
                  {words.map((word, wordIdx) => {
                    const graphemes = splitWordIntoGraphemes(word);
                    const wordKey = `${lineIdx}:${wordIdx}`;
                    const wordChords = getWordChords(
                      chordsSource,
                      lineIdx,
                      wordIdx,
                      graphemes.length
                    );
                    const chordByGrapheme = new Map<number | "end", string>();
                    for (const entry of wordChords) {
                      chordByGrapheme.set(entry.graphemeIdx, entry.chord);
                    }
                    const isWordSelected =
                      editMode &&
                      activeWordInfo?.lineIdx === lineIdx &&
                      activeWordInfo?.wordIdx === wordIdx;

                    return (
                      <span
                        key={wordKey}
                        className={`word-slot ${
                          isWordSelected ? "word-selected" : ""
                        }`}
                        data-word-key={wordKey}
                        onClick={() => {
                          if (editMode) handleWordClick(lineIdx, wordIdx, graphemes);
                        }}
                      >
                        <span className="lyric-word-cluster">
                          {graphemes.map((g, gIdx) => {
                            const gSlotKey = formatSlotKey(lineIdx, wordIdx, gIdx);
                            const chordVal = showChords
                              ? chordByGrapheme.get(gIdx) || ""
                              : "";
                            const isSlotActive =
                              editMode && editingSlot === gSlotKey;

                            return (
                              <span
                                key={gIdx}
                                className={`grapheme-unit ${
                                  isSlotActive ? "slot-active" : ""
                                }`}
                                onClick={(e) => {
                                  if (!editMode) return;
                                  e.stopPropagation();
                                  startEditingSlot(gSlotKey);
                                }}
                              >
                                {chordVal && (
                                  <span
                                    className={`chord-anchor-float ${
                                      editMode ? "editable" : ""
                                    } ${isSlotActive ? "is-editing" : ""}`}
                                  >
                                    {chordVal}
                                  </span>
                                )}
                                {editMode &&
                                  !chordVal &&
                                  gIdx === 0 &&
                                  wordChords.length === 0 && (
                                    <span
                                      className={`chord-plus-hint ${
                                        isSlotActive ? "is-editing" : ""
                                      }`}
                                      aria-hidden="true"
                                    >
                                      +
                                    </span>
                                  )}
                                <span className="grapheme-char">{g}</span>
                              </span>
                            );
                          })}

                          {(() => {
                            const endSlotKey = formatSlotKey(
                              lineIdx,
                              wordIdx,
                              "end"
                            );
                            const endChord = showChords
                              ? chordByGrapheme.get("end") || ""
                              : "";
                            const isEndActive =
                              editMode && editingSlot === endSlotKey;
                            if (!endChord && !editMode) return null;
                            return (
                              <span
                                className={`grapheme-unit grapheme-end-slot ${
                                  isEndActive ? "slot-active" : ""
                                }`}
                                onClick={(e) => {
                                  if (!editMode) return;
                                  e.stopPropagation();
                                  startEditingSlot(endSlotKey);
                                }}
                              >
                                {endChord && (
                                  <span
                                    className={`chord-anchor-float ${
                                      editMode ? "editable" : ""
                                    } ${isEndActive ? "is-editing" : ""}`}
                                  >
                                    {endChord}
                                  </span>
                                )}
                              </span>
                            );
                          })()}
                        </span>
                      </span>
                    );
                  })}
                </div>
              );
            })}
          </div>
        ))}
      </div>
    </>
  );
};
