import React, { useEffect, useMemo, useRef, useState } from "react";
import { ClipboardCheck, ClipboardCopy } from "lucide-react";
import { Song } from "../types";
import { getDiatonicChordsForKey } from "../utils/chords";
import {
  copyStanzaChords,
  formatSlotKey,
  getWordChords,
  parseChordsAndLyrics,
  parseSlotKey,
  serializeToBracketText,
  splitWordIntoGraphemes,
} from "../utils/chordParser";
import { ChordEditorMode, StickyChordDock } from "./StickyChordDock";

interface EditableChordSheetProps {
  song: Song;
  displayKey: string;
  displayChords: Record<string, string>;
  showChords: boolean;
  editMode: boolean;
  columns: 1 | 2;
  lyricSize: number;
  chordSize: number;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onExitEditMode: () => void;
  onUpdateChord: (slotKey: string, value: string) => void;
  onMoveChord: (fromSlotKey: string, toSlotKey: string, chord: string) => void;
  onReplaceChords: (nextChords: Record<string, string>) => void;
  onApplyBracketEdit: (nextLyrics: string, nextChords: Record<string, string>) => void;
  onNotify?: (msg: string) => void;
}

interface DragState {
  fromSlotKey: string;
  chord: string;
  pointerId: number;
  startX: number;
  startY: number;
  dragging: boolean;
  hoverSlotKey: string | null;
}

interface StanzaGroup {
  id: number;
  label: string;
  lines: Array<{ lineIdx: number; text: string }>;
}

function buildStanzas(lines: string[]): StanzaGroup[] {
  const stanzas: StanzaGroup[] = [];
  let current: Array<{ lineIdx: number; text: string }> = [];

  lines.forEach((rawLine, lineIdx) => {
    const trimmed = rawLine.trim();
    if (!trimmed) {
      if (current.length > 0) {
        const heading = current[0].text.match(/^\[([^\]\[]+)\]$/);
        stanzas.push({
          id: stanzas.length,
          label: heading ? heading[1] : `Stanza ${stanzas.length + 1}`,
          lines: current,
        });
        current = [];
      }
    } else {
      current.push({ lineIdx, text: trimmed });
    }
  });
  if (current.length > 0) {
    const heading = current[0].text.match(/^\[([^\]\[]+)\]$/);
    stanzas.push({
      id: stanzas.length,
      label: heading ? heading[1] : `Stanza ${stanzas.length + 1}`,
      lines: current,
    });
  }
  return stanzas;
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
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  onExitEditMode,
  onUpdateChord,
  onMoveChord,
  onReplaceChords,
  onApplyBracketEdit,
  onNotify,
}) => {
  const [editorMode, setEditorMode] = useState<ChordEditorMode>("visual");
  const [activeBrush, setActiveBrush] = useState<string | null>(null);
  const [eraserActive, setEraserActive] = useState(false);
  const [selectedSlot, setSelectedSlot] = useState<string | null>(null);
  const [copiedStanza, setCopiedStanza] = useState<{
    label: string;
    lineIndices: number[];
  } | null>(null);
  const [dragState, setDragState] = useState<DragState | null>(null);
  const [bracketDraft, setBracketDraft] = useState("");
  const [bracketDirty, setBracketDirty] = useState(false);

  const sheetRef = useRef<HTMLDivElement | null>(null);
  const bracketRef = useRef<HTMLTextAreaElement | null>(null);
  const dragRef = useRef<DragState | null>(null);

  const diatonicPalette = useMemo(
    () => getDiatonicChordsForKey(displayKey || song.key),
    [displayKey, song.key]
  );

  useEffect(() => {
    setSelectedSlot(null);
    setActiveBrush(null);
    setEraserActive(false);
    setCopiedStanza(null);
    setEditorMode("visual");
    setDragState(null);
    dragRef.current = null;
  }, [song.id, editMode]);

  // Keep Bracket Text synced when entering bracket mode or after undo/redo
  useEffect(() => {
    if (editMode && editorMode === "bracket" && !bracketDirty) {
      setBracketDraft(serializeToBracketText(song.lyrics, song.chords));
    }
  }, [editMode, editorMode, song.lyrics, song.chords, bracketDirty]);

  // Keyboard Undo / Redo shortcuts while editing chords
  useEffect(() => {
    if (!editMode) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      const isMod = e.metaKey || e.ctrlKey;
      if (!isMod) return;
      if (editorMode === "bracket") return; // let native textarea handle its own undo
      if (e.key.toLowerCase() === "z") {
        e.preventDefault();
        if (e.shiftKey) {
          if (canRedo) onRedo();
        } else if (canUndo) {
          onUndo();
        }
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [editMode, editorMode, canUndo, canRedo, onUndo, onRedo]);

  const lines = useMemo(
    () => song.lyrics.replace(/\r\n/g, "\n").split("\n"),
    [song.lyrics]
  );

  const stanzas = useMemo(() => buildStanzas(lines), [lines]);

  const selectedParsed = useMemo(
    () => (selectedSlot ? parseSlotKey(selectedSlot) : null),
    [selectedSlot]
  );

  const selectedWordGraphemes = useMemo(() => {
    if (!selectedParsed) return [];
    const lineText = (lines[selectedParsed.lineIdx] || "").trim();
    const words = lineText.split(/\s+/);
    const word = words[selectedParsed.wordIdx] || "";
    return splitWordIntoGraphemes(word);
  }, [selectedParsed, lines]);

  const canNudgeLeft = Boolean(
    editMode &&
      editorMode === "visual" &&
      selectedSlot &&
      selectedParsed &&
      song.chords[selectedSlot] &&
      selectedParsed.graphemeIdx !== 0
  );

  const canNudgeRight = Boolean(
    editMode &&
      editorMode === "visual" &&
      selectedSlot &&
      selectedParsed &&
      song.chords[selectedSlot] &&
      selectedParsed.graphemeIdx !== "end"
  );

  const nudgeSelectedSlot = (dir: -1 | 1) => {
    if (!selectedSlot || !selectedParsed) return;
    const chord = song.chords[selectedSlot];
    if (!chord) return;
    const positions: Array<number | "end"> = [
      ...selectedWordGraphemes.map((_, idx) => idx),
      "end",
    ];
    const currentIdx = positions.indexOf(selectedParsed.graphemeIdx);
    if (currentIdx === -1) return;
    const nextIdx = currentIdx + dir;
    if (nextIdx < 0 || nextIdx >= positions.length) return;
    const toKey = formatSlotKey(
      selectedParsed.lineIdx,
      selectedParsed.wordIdx,
      positions[nextIdx]
    );
    onMoveChord(selectedSlot, toKey, chord);
    setSelectedSlot(toKey);
  };

  const handleBracketChange = (nextVal: string) => {
    setBracketDraft(nextVal);
    setBracketDirty(true);
  };

  const commitBracketDraft = (exitAfter = false) => {
    if (editorMode === "bracket" && bracketDirty) {
      const parsed = parseChordsAndLyrics(bracketDraft);
      onApplyBracketEdit(parsed.lyrics, parsed.chords);
      setBracketDirty(false);
    }
    if (exitAfter) onExitEditMode();
  };

  const insertBracketChordAtCursor = (chord: string) => {
    const el = bracketRef.current;
    const token = `[${chord}]`;
    if (!el) {
      handleBracketChange(`${bracketDraft}${token}`);
      return;
    }
    const start = el.selectionStart ?? bracketDraft.length;
    const end = el.selectionEnd ?? bracketDraft.length;
    const nextVal =
      bracketDraft.slice(0, start) + token + bracketDraft.slice(end);
    handleBracketChange(nextVal);
    requestAnimationFrame(() => {
      el.focus();
      const pos = start + token.length;
      el.setSelectionRange(pos, pos);
    });
  };

  const handleGraphemeTap = (slotKey: string) => {
    if (!editMode) return;
    if (eraserActive) {
      if (song.chords[slotKey]) {
        onUpdateChord(slotKey, "");
      }
      setSelectedSlot(null);
      return;
    }
    if (activeBrush) {
      onUpdateChord(slotKey, activeBrush);
      setSelectedSlot(slotKey);
      return;
    }
    setSelectedSlot(slotKey);
  };

  // Drag-to-slide chord badges across grapheme units using Pointer Events
  const handleChordPointerDown = (
    e: React.PointerEvent<HTMLSpanElement>,
    fromSlotKey: string,
    chord: string
  ) => {
    if (!editMode) return;
    e.stopPropagation();
    if (eraserActive) {
      onUpdateChord(fromSlotKey, "");
      setSelectedSlot(null);
      return;
    }
    const target = e.currentTarget;
    target.setPointerCapture?.(e.pointerId);
    const nextDrag: DragState = {
      fromSlotKey,
      chord,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      dragging: false,
      hoverSlotKey: fromSlotKey,
    };
    dragRef.current = nextDrag;
    setDragState(nextDrag);
    setSelectedSlot(fromSlotKey);
  };

  const handleChordPointerMove = (e: React.PointerEvent<HTMLSpanElement>) => {
    const current = dragRef.current;
    if (!current || current.pointerId !== e.pointerId) return;
    const dist = Math.hypot(
      e.clientX - current.startX,
      e.clientY - current.startY
    );
    const isDragging = current.dragging || dist > 5;
    if (!isDragging) return;

    const elements = document.elementsFromPoint(e.clientX, e.clientY);
    let foundSlot: string | null = current.hoverSlotKey;
    for (const el of elements) {
      if (el instanceof HTMLElement && el.dataset.graphemeSlot) {
        foundSlot = el.dataset.graphemeSlot;
        break;
      }
    }
    const updated: DragState = {
      ...current,
      dragging: true,
      hoverSlotKey: foundSlot,
    };
    dragRef.current = updated;
    setDragState(updated);
  };

  const handleChordPointerUp = (e: React.PointerEvent<HTMLSpanElement>) => {
    const current = dragRef.current;
    if (!current || current.pointerId !== e.pointerId) return;
    if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }

    if (
      current.dragging &&
      current.hoverSlotKey &&
      current.hoverSlotKey !== current.fromSlotKey
    ) {
      onMoveChord(current.fromSlotKey, current.hoverSlotKey, current.chord);
      setSelectedSlot(current.hoverSlotKey);
    } else if (!current.dragging && activeBrush) {
      // Short tap on an existing chord while a brush is active replaces it
      onUpdateChord(current.fromSlotKey, activeBrush);
      setSelectedSlot(current.fromSlotKey);
    }

    dragRef.current = null;
    setDragState(null);
  };

  const bracketPreviewParsed = useMemo(
    () =>
      editorMode === "bracket"
        ? parseChordsAndLyrics(bracketDraft)
        : { lyrics: song.lyrics, chords: song.chords },
    [editorMode, bracketDraft, song.lyrics, song.chords]
  );

  const renderSheetContent = (
    sheetLyrics: string,
    sheetChords: Record<string, string>,
    interactive: boolean
  ) => {
    const sheetLines = sheetLyrics.replace(/\r\n/g, "\n").split("\n");
    const sheetStanzas = buildStanzas(sheetLines);

    return (
      <div
        ref={interactive ? sheetRef : undefined}
        className={`sheet-body cols-${interactive ? columns : 1} ${
          showChords && interactive ? "edit-mode" : ""
        } ${interactive && eraserActive ? "eraser-cursor" : ""} ${
          interactive && activeBrush && !eraserActive ? "brush-cursor" : ""
        }`}
        style={
          {
            "--lyric-size": `${lyricSize}px`,
            "--chord-size": `${chordSize}px`,
          } as React.CSSProperties
        }
      >
        {sheetStanzas.map((stanza) => {
          const stanzaLineIndices = stanza.lines.map((l) => l.lineIdx);
          const stanzaHasChords = stanzaLineIndices.some((lIdx) => {
            const txt = (sheetLines[lIdx] || "").trim();
            if (!txt || /^\[[^\]\[]+\]$/.test(txt)) return false;
            return txt.split(/\s+/).some((w, wIdx) => {
              const gCount = splitWordIntoGraphemes(w).length;
              return getWordChords(sheetChords, lIdx, wIdx, gCount).length > 0;
            });
          });

          return (
            <div key={stanza.id} className="stanza-block">
              {interactive && (
                <div className="stanza-tools">
                  <span className="stanza-tool-label">{stanza.label}</span>
                  <div className="stanza-tool-btns">
                    <button
                      type="button"
                      className="stanza-mini-btn"
                      disabled={!stanzaHasChords}
                      onClick={() => {
                        setCopiedStanza({
                          label: stanza.label,
                          lineIndices: stanzaLineIndices,
                        });
                        onNotify?.(`Copied chords from ${stanza.label}`);
                      }}
                      title={`Copy chords from ${stanza.label}`}
                    >
                      <ClipboardCopy size={12} />
                      <span>Copy Chords</span>
                    </button>
                    {copiedStanza && (
                      <button
                        type="button"
                        className="stanza-mini-btn paste-btn"
                        onClick={() => {
                          const nextChords = copyStanzaChords(
                            song.lyrics,
                            song.chords,
                            copiedStanza.lineIndices,
                            stanzaLineIndices
                          );
                          onReplaceChords(nextChords);
                          onNotify?.(
                            `Pasted ${copiedStanza.label} chords onto ${stanza.label}`
                          );
                        }}
                        title={`Paste ${copiedStanza.label} chords here`}
                      >
                        <ClipboardCheck size={12} />
                        <span>Paste</span>
                      </button>
                    )}
                  </div>
                </div>
              )}

              {stanza.lines.map(({ lineIdx, text }) => {
                if (/^\[[^\]\[]+\]$/.test(text)) {
                  if (interactive) return null; // section label already shown in stanza-tools
                  return (
                    <div key={lineIdx} className="section-heading">
                      {text.slice(1, -1)}
                    </div>
                  );
                }

                const words = text.split(/\s+/);
                const lineHasChords = words.some((word, wIdx) => {
                  const gCount = splitWordIntoGraphemes(word).length;
                  return (
                    getWordChords(sheetChords, lineIdx, wIdx, gCount).length > 0
                  );
                });
                const reserveChordSpace =
                  showChords && (interactive || lineHasChords);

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
                        sheetChords,
                        lineIdx,
                        wordIdx,
                        graphemes.length
                      );
                      const chordByGrapheme = new Map<number | "end", string>();
                      for (const entry of wordChords) {
                        chordByGrapheme.set(entry.graphemeIdx, entry.chord);
                      }

                      return (
                        <span
                          key={wordKey}
                          className="word-slot"
                          data-word-key={wordKey}
                        >
                          <span className="lyric-word-cluster">
                            {graphemes.map((g, gIdx) => {
                              const gSlotKey = formatSlotKey(
                                lineIdx,
                                wordIdx,
                                gIdx
                              );
                              const chordVal = showChords
                                ? chordByGrapheme.get(gIdx) || ""
                                : "";
                              const isSelected =
                                interactive && selectedSlot === gSlotKey;
                              const isDropHover =
                                interactive &&
                                dragState?.dragging &&
                                dragState.hoverSlotKey === gSlotKey;

                              return (
                                <span
                                  key={gIdx}
                                  data-grapheme-slot={
                                    interactive ? gSlotKey : undefined
                                  }
                                  className={`grapheme-unit ${
                                    isSelected ? "slot-active" : ""
                                  } ${isDropHover ? "drop-target" : ""}`}
                                  onClick={(e) => {
                                    if (!interactive) return;
                                    e.stopPropagation();
                                    handleGraphemeTap(gSlotKey);
                                  }}
                                >
                                  {chordVal && (
                                    <span
                                      className={`chord-anchor-float ${
                                        interactive ? "editable draggable" : ""
                                      } ${isSelected ? "is-editing" : ""} ${
                                        interactive &&
                                        dragState?.dragging &&
                                        dragState.fromSlotKey === gSlotKey
                                          ? "is-dragging"
                                          : ""
                                      }`}
                                      onPointerDown={(e) =>
                                        handleChordPointerDown(
                                          e,
                                          gSlotKey,
                                          chordVal
                                        )
                                      }
                                      onPointerMove={handleChordPointerMove}
                                      onPointerUp={handleChordPointerUp}
                                      onPointerCancel={handleChordPointerUp}
                                    >
                                      {chordVal}
                                    </span>
                                  )}
                                  {interactive &&
                                    !chordVal &&
                                    gIdx === 0 &&
                                    wordChords.length === 0 && (
                                      <span
                                        className={`chord-plus-hint ${
                                          isSelected ? "is-editing" : ""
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
                              const isEndSelected =
                                interactive && selectedSlot === endSlotKey;
                              const isEndDropHover =
                                interactive &&
                                dragState?.dragging &&
                                dragState.hoverSlotKey === endSlotKey;
                              if (!endChord && !interactive) return null;

                              return (
                                <span
                                  data-grapheme-slot={
                                    interactive ? endSlotKey : undefined
                                  }
                                  className={`grapheme-unit grapheme-end-slot ${
                                    isEndSelected ? "slot-active" : ""
                                  } ${isEndDropHover ? "drop-target" : ""}`}
                                  onClick={(e) => {
                                    if (!interactive) return;
                                    e.stopPropagation();
                                    handleGraphemeTap(endSlotKey);
                                  }}
                                >
                                  {endChord && (
                                    <span
                                      className={`chord-anchor-float ${
                                        interactive ? "editable draggable" : ""
                                      } ${isEndSelected ? "is-editing" : ""} ${
                                        interactive &&
                                        dragState?.dragging &&
                                        dragState.fromSlotKey === endSlotKey
                                          ? "is-dragging"
                                          : ""
                                      }`}
                                      onPointerDown={(e) =>
                                        handleChordPointerDown(
                                          e,
                                          endSlotKey,
                                          endChord
                                        )
                                      }
                                      onPointerMove={handleChordPointerMove}
                                      onPointerUp={handleChordPointerUp}
                                      onPointerCancel={handleChordPointerUp}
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
          );
        })}
      </div>
    );
  };

  if (!editMode) {
    return renderSheetContent(song.lyrics, displayChords, false);
  }

  return (
    <div className="chord-editor-wrapper">
      {editorMode === "bracket" ? (
        <div className="bracket-split-editor">
          <div className="bracket-pane">
            <div className="bracket-pane-head">
              <span className="palette-label">
                Inline Bracket Text ([Chord]word)
              </span>
              {bracketDirty && (
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => commitBracketDraft(false)}
                >
                  Apply Changes
                </button>
              )}
            </div>
            <textarea
              ref={bracketRef}
              className="bracket-textarea"
              value={bracketDraft}
              onChange={(e) => handleBracketChange(e.target.value)}
              spellCheck={false}
              placeholder="[D]अर्द्ध [G]निशामा लिई सु[A7]सन्देश"
            />
          </div>

          <div className="bracket-pane">
            <div className="bracket-pane-head">
              <span className="palette-label">Live Preview</span>
            </div>
            <div className="bracket-preview-box">
              {renderSheetContent(
                bracketPreviewParsed.lyrics,
                bracketPreviewParsed.chords,
                false
              )}
            </div>
          </div>
        </div>
      ) : (
        <>
          {stanzas.length > 0 && (
            <p className="editor-inline-tip">
              Pick a chord in the dock below and tap any letter to stamp it, or
              drag any chord badge left/right to slide it cleanly.
            </p>
          )}
          {renderSheetContent(song.lyrics, song.chords, true)}
        </>
      )}

      <StickyChordDock
        songKey={song.key}
        diatonicPalette={diatonicPalette}
        editorMode={editorMode}
        onChangeEditorMode={(nextMode) => {
          if (nextMode === "visual" && editorMode === "bracket") {
            commitBracketDraft(false);
          } else if (nextMode === "bracket" && editorMode === "visual") {
            setBracketDraft(serializeToBracketText(song.lyrics, song.chords));
            setBracketDirty(false);
          }
          setEditorMode(nextMode);
        }}
        activeBrush={activeBrush}
        eraserActive={eraserActive}
        onSelectBrush={(chord) => {
          if (editorMode === "bracket") {
            if (chord) insertBracketChordAtCursor(chord);
            return;
          }
          setEraserActive(false);
          setActiveBrush(chord);
        }}
        onToggleEraser={() => {
          setEraserActive((v) => {
            if (!v) setActiveBrush(null);
            return !v;
          });
        }}
        onApplyCustomChord={(chord) => {
          if (editorMode === "bracket") {
            insertBracketChordAtCursor(chord);
            return;
          }
          setEraserActive(false);
          setActiveBrush(chord);
          if (selectedSlot) {
            onUpdateChord(selectedSlot, chord);
          }
        }}
        canNudgeLeft={canNudgeLeft}
        canNudgeRight={canNudgeRight}
        onNudgeLeft={() => nudgeSelectedSlot(-1)}
        onNudgeRight={() => nudgeSelectedSlot(1)}
        canUndo={canUndo}
        canRedo={canRedo}
        onUndo={onUndo}
        onRedo={onRedo}
        onDone={() => commitBracketDraft(true)}
      />
    </div>
  );
};
