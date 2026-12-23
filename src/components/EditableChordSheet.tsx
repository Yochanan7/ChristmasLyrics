import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ClipboardCheck, ClipboardCopy } from "lucide-react";
import { Song } from "../types";
import { getDiatonicChordsForKey } from "../utils/chords";
import {
  copyStanzaChords,
  formatLyricsWithChords,
  formatSlotKey,
  getWordChords,
  hasEmbeddedChordLines,
  isChordLineWithCues,
  isNoteLine,
  parseChordsAndLyrics,
  parseSlotKey,
  splitWordIntoGraphemes,
  transposeNotepadLine,
  transposeNotepadLyrics,
} from "../utils/chordParser";
import { ChordEditorMode, StickyChordDock } from "./StickyChordDock";

interface EditableChordSheetProps {
  song: Song;
  displayKey: string;
  displayChords: Record<string, string>;
  transposeSteps?: number;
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

function isEditableInputFocused(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName.toLowerCase();
  return (
    tag === "input" ||
    tag === "textarea" ||
    tag === "select" ||
    target.isContentEditable
  );
}

export const EditableChordSheet: React.FC<EditableChordSheetProps> = ({
  song,
  displayKey,
  displayChords,
  transposeSteps = 0,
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
  const [editorMode, setEditorMode] = useState<ChordEditorMode>("notepad");
  const [activeBrush, setActiveBrush] = useState<string | null>(null);
  const [eraserActive, setEraserActive] = useState(false);
  const [selectedSlot, setSelectedSlot] = useState<string | null>(null);
  const [inlineEditSlot, setInlineEditSlot] = useState<string | null>(null);
  const [inlineDraft, setInlineDraft] = useState("");
  const [readStanzaIdx, setReadStanzaIdx] = useState<number>(-1);
  const [copiedStanza, setCopiedStanza] = useState<{
    label: string;
    lineIndices: number[];
  } | null>(null);
  const [dragState, setDragState] = useState<DragState | null>(null);
  const [notepadDraft, setNotepadDraft] = useState("");
  const [notepadDirty, setNotepadDirty] = useState(false);

  const sheetRef = useRef<HTMLDivElement | null>(null);
  const notepadRef = useRef<HTMLTextAreaElement | null>(null);
  const inlineInputRef = useRef<HTMLInputElement | null>(null);
  const dragRef = useRef<DragState | null>(null);

  const isNotepadSong = useMemo(
    () => hasEmbeddedChordLines(song.lyrics),
    [song.lyrics]
  );

  const buildInitialNotepadText = useCallback(() => {
    if (hasEmbeddedChordLines(song.lyrics)) {
      return song.lyrics;
    }
    return formatLyricsWithChords(song.lyrics, song.chords);
  }, [song.lyrics, song.chords]);

  const diatonicPalette = useMemo(
    () => getDiatonicChordsForKey(displayKey || song.key),
    [displayKey, song.key]
  );

  useEffect(() => {
    setSelectedSlot(null);
    setInlineEditSlot(null);
    setInlineDraft("");
    setActiveBrush(null);
    setEraserActive(false);
    setCopiedStanza(null);
    setEditorMode("notepad");
    setDragState(null);
    setReadStanzaIdx(-1);
    dragRef.current = null;
    if (editMode) {
      setNotepadDraft(buildInitialNotepadText());
      setNotepadDirty(false);
    }
  }, [song.id, editMode, buildInitialNotepadText]);

  // Focus inline chord input as soon as it opens
  useEffect(() => {
    if (inlineEditSlot && inlineInputRef.current) {
      const el = inlineInputRef.current;
      el.focus();
      const len = el.value.length;
      el.setSelectionRange(len, len);
    }
  }, [inlineEditSlot]);

  // Keep Notepad Text synced after undo/redo when not mid-edit
  useEffect(() => {
    if (editMode && editorMode === "notepad" && !notepadDirty) {
      setNotepadDraft(buildInitialNotepadText());
    }
  }, [editMode, editorMode, song.lyrics, song.chords, notepadDirty, buildInitialNotepadText]);

  const lines = useMemo(
    () => song.lyrics.replace(/\r\n/g, "\n").split("\n"),
    [song.lyrics]
  );

  const stanzas = useMemo(() => buildStanzas(lines), [lines]);

  // Helper: all lyric line indices (non-empty, non-section-header)
  const lyricLineIndices = useMemo(() => {
    const out: number[] = [];
    lines.forEach((raw, idx) => {
      const trimmed = raw.trim();
      if (trimmed && !/^\[[^\]\[]+\]$/.test(trimmed)) out.push(idx);
    });
    return out;
  }, [lines]);

  // Helper: all grapheme slots on a specific lyric line (crosses word boundaries cleanly!)
  const getLineSlots = useCallback(
    (lineIdx: number): string[] => {
      const trimmed = (lines[lineIdx] || "").trim();
      if (!trimmed || /^\[[^\]\[]+\]$/.test(trimmed)) return [];
      const words = trimmed.split(/\s+/);
      const slots: string[] = [];
      words.forEach((word, wordIdx) => {
        const graphemes = splitWordIntoGraphemes(word);
        graphemes.forEach((_, gIdx) => {
          slots.push(formatSlotKey(lineIdx, wordIdx, gIdx));
        });
        slots.push(formatSlotKey(lineIdx, wordIdx, "end"));
      });
      return slots;
    },
    [lines]
  );

  // Helper: all word-start slots across the song (for Tab / Shift+Tab)
  const allWordStartSlots = useMemo(() => {
    const slots: string[] = [];
    lyricLineIndices.forEach((lineIdx) => {
      const words = (lines[lineIdx] || "").trim().split(/\s+/);
      words.forEach((_, wordIdx) => {
        slots.push(formatSlotKey(lineIdx, wordIdx, 0));
      });
    });
    return slots;
  }, [lyricLineIndices, lines]);

  // Initialize blinking notepad cursor on the first word when entering Visual edit mode
  useEffect(() => {
    if (
      editMode &&
      editorMode === "visual" &&
      !selectedSlot &&
      allWordStartSlots.length > 0
    ) {
      setSelectedSlot(allWordStartSlots[0]);
    }
  }, [editMode, editorMode, selectedSlot, allWordStartSlots]);

  // Helper: first lyric slot of every stanza/section (for Cmd/Ctrl + Enter)
  const stanzaStartSlots = useMemo(() => {
    return stanzas
      .map((stanza) => {
        const firstLyricLine = stanza.lines.find(
          (l) => !/^\[[^\]\[]+\]$/.test(l.text)
        );
        return firstLyricLine
          ? {
              stanzaId: stanza.id,
              lineIdx: firstLyricLine.lineIdx,
              slotKey: formatSlotKey(firstLyricLine.lineIdx, 0, 0),
            }
          : null;
      })
      .filter((x): x is { stanzaId: number; lineIdx: number; slotKey: string } =>
        Boolean(x)
      );
  }, [stanzas]);

  const scrollSlotIntoView = useCallback((slotKey: string) => {
    requestAnimationFrame(() => {
      const el = sheetRef.current?.querySelector<HTMLElement>(
        `[data-grapheme-slot="${slotKey}"]`
      );
      el?.scrollIntoView({ behavior: "smooth", block: "center", inline: "nearest" });
    });
  }, []);

  const jumpToAdjacentStanza = useCallback(
    (dir: 1 | -1) => {
      if (stanzas.length === 0) return;

      // In Read mode: scroll to next/prev stanza block
      if (!editMode) {
        const nextIdx =
          readStanzaIdx < 0
            ? dir === 1
              ? 0
              : stanzas.length - 1
            : (readStanzaIdx + dir + stanzas.length) % stanzas.length;
        setReadStanzaIdx(nextIdx);
        const stanzaEl = sheetRef.current?.querySelector<HTMLElement>(
          `[data-stanza-id="${stanzas[nextIdx].id}"]`
        );
        stanzaEl?.scrollIntoView({ behavior: "smooth", block: "start" });
        return;
      }

      // In Visual Edit mode: jump selected slot to first word of next/prev stanza
      if (stanzaStartSlots.length === 0) return;
      let currentIdx = -1;
      if (selectedSlot) {
        const parsed = parseSlotKey(selectedSlot);
        if (parsed) {
          currentIdx = stanzas.findIndex((stanza) =>
            stanza.lines.some((l) => l.lineIdx === parsed.lineIdx)
          );
        }
      }
      const nextStanzaPos =
        currentIdx === -1
          ? dir === 1
            ? 0
            : stanzaStartSlots.length - 1
          : (currentIdx + dir + stanzaStartSlots.length) % stanzaStartSlots.length;
      const target = stanzaStartSlots[nextStanzaPos];
      setSelectedSlot(target.slotKey);
      setInlineEditSlot(null);
      scrollSlotIntoView(target.slotKey);
    },
    [editMode, stanzas, readStanzaIdx, stanzaStartSlots, selectedSlot, scrollSlotIntoView]
  );

  const selectedParsed = useMemo(
    () => (selectedSlot ? parseSlotKey(selectedSlot) : null),
    [selectedSlot]
  );

  const canNudgeLeft = useMemo(() => {
    if (!editMode || editorMode !== "visual" || !selectedSlot || !selectedParsed) {
      return false;
    }
    if (!song.chords[selectedSlot]) return false;
    const lineSlots = getLineSlots(selectedParsed.lineIdx);
    return lineSlots.indexOf(selectedSlot) > 0;
  }, [editMode, editorMode, selectedSlot, selectedParsed, song.chords, getLineSlots]);

  const canNudgeRight = useMemo(() => {
    if (!editMode || editorMode !== "visual" || !selectedSlot || !selectedParsed) {
      return false;
    }
    if (!song.chords[selectedSlot]) return false;
    const lineSlots = getLineSlots(selectedParsed.lineIdx);
    const idx = lineSlots.indexOf(selectedSlot);
    return idx >= 0 && idx < lineSlots.length - 1;
  }, [editMode, editorMode, selectedSlot, selectedParsed, song.chords, getLineSlots]);

  // Moves chord (or selection cursor) 1 grapheme left/right — smoothly across words on the same line!
  const stepSelectedSlot = useCallback(
    (dir: -1 | 1, moveChordIfPresent = true) => {
      if (!selectedSlot || !selectedParsed) {
        const firstSlot = allWordStartSlots[0];
        if (firstSlot) {
          setSelectedSlot(firstSlot);
          scrollSlotIntoView(firstSlot);
        }
        return;
      }
      const lineSlots = getLineSlots(selectedParsed.lineIdx);
      const currentIdx = lineSlots.indexOf(selectedSlot);
      if (currentIdx === -1) return;
      const targetIdx = currentIdx + dir;
      if (targetIdx < 0 || targetIdx >= lineSlots.length) return;

      const toKey = lineSlots[targetIdx];
      const existingChord = song.chords[selectedSlot];

      if (moveChordIfPresent && existingChord) {
        onMoveChord(selectedSlot, toKey, existingChord);
      }
      setSelectedSlot(toKey);
      scrollSlotIntoView(toKey);
    },
    [
      selectedSlot,
      selectedParsed,
      allWordStartSlots,
      getLineSlots,
      song.chords,
      onMoveChord,
      scrollSlotIntoView,
    ]
  );

  const openInlineEditor = useCallback(
    (slotKey: string, initialText?: string) => {
      if (!editMode || editorMode !== "visual") return;
      setSelectedSlot(slotKey);
      setInlineEditSlot(slotKey);
      setInlineDraft(
        initialText !== undefined ? initialText : song.chords[slotKey] || ""
      );
    },
    [editMode, editorMode, song.chords]
  );

  const commitInlineEditor = useCallback(
    (opts?: { moveWordDir?: -1 | 1; jumpStanzaDir?: 1 | -1 }) => {
      if (!inlineEditSlot) return;
      const targetSlot = inlineEditSlot;
      const cleaned = inlineDraft.trim();
      onUpdateChord(targetSlot, cleaned);
      setInlineEditSlot(null);
      setInlineDraft("");

      if (opts?.jumpStanzaDir) {
        jumpToAdjacentStanza(opts.jumpStanzaDir);
        return;
      }

      if (opts?.moveWordDir) {
        const parsed = parseSlotKey(targetSlot);
        if (parsed) {
          const wordStartKey = formatSlotKey(parsed.lineIdx, parsed.wordIdx, 0);
          const idx = allWordStartSlots.indexOf(wordStartKey);
          const nextIdx = idx + opts.moveWordDir;
          if (idx !== -1 && nextIdx >= 0 && nextIdx < allWordStartSlots.length) {
            const nextKey = allWordStartSlots[nextIdx];
            setSelectedSlot(nextKey);
            scrollSlotIntoView(nextKey);
            return;
          }
        }
      }

      setSelectedSlot(targetSlot);
    },
    [
      inlineEditSlot,
      inlineDraft,
      onUpdateChord,
      jumpToAdjacentStanza,
      allWordStartSlots,
      scrollSlotIntoView,
    ]
  );

  // Global keyboard controls (Cmd/Ctrl+Enter next section, Undo/Redo, Arrows move chord, Type-to-Edit!)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const isMod = e.metaKey || e.ctrlKey;

      // Cmd/Ctrl + "+" (or "=") adds a new chord badge at the current cursor index
      if (isMod && (e.key === "+" || e.key === "=")) {
        e.preventDefault();
        const targetSlot = selectedSlot || allWordStartSlots[0];
        if (targetSlot) {
          openInlineEditor(targetSlot, song.chords[targetSlot] || "");
        }
        return;
      }

      // Cmd/Ctrl + Enter jumps to next section (Shift+Cmd/Ctrl+Enter -> previous section)
      if (isMod && e.key === "Enter") {
        if (editMode && editorMode === "notepad") return;
        e.preventDefault();
        if (inlineEditSlot) {
          commitInlineEditor({ jumpStanzaDir: e.shiftKey ? -1 : 1 });
        } else {
          jumpToAdjacentStanza(e.shiftKey ? -1 : 1);
        }
        return;
      }

      if (!editMode || editorMode !== "visual") return;

      // Cmd/Ctrl + Backspace/Delete deletes chord badge at current cursor
      if (isMod && (e.key === "Backspace" || e.key === "Delete")) {
        if (selectedSlot && song.chords[selectedSlot]) {
          e.preventDefault();
          setInlineEditSlot(null);
          setInlineDraft("");
          onUpdateChord(selectedSlot, "");
        }
        return;
      }

      // Undo / Redo
      if (isMod && e.key.toLowerCase() === "z") {
        e.preventDefault();
        if (e.shiftKey) {
          if (canRedo) onRedo();
        } else if (canUndo) {
          onUndo();
        }
        return;
      }

      // If typing inside an input/textarea/select, let it handle normal keys
      if (isEditableInputFocused(e.target)) return;

      // Escape clears brush/eraser (keeps blinking cursor visible unless pressed again)
      if (e.key === "Escape") {
        if (activeBrush || eraserActive) {
          setActiveBrush(null);
          setEraserActive(false);
        } else {
          setSelectedSlot(null);
        }
        return;
      }

      // Arrow keys: notepad cursor navigation (hold Shift or Alt/Option to slide the chord itself!)
      if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
        e.preventDefault();
        const shouldSlideChord = e.shiftKey || e.altKey;
        stepSelectedSlot(e.key === "ArrowLeft" ? -1 : 1, shouldSlideChord);
        return;
      }

      // Home / End: jump blinking cursor to start / end of the current lyric line
      if (e.key === "Home" || e.key === "End") {
        if (!selectedParsed) return;
        e.preventDefault();
        const lineSlots = getLineSlots(selectedParsed.lineIdx);
        if (lineSlots.length === 0) return;
        const target =
          e.key === "Home" ? lineSlots[0] : lineSlots[lineSlots.length - 1];
        setSelectedSlot(target);
        scrollSlotIntoView(target);
        return;
      }

      // Arrow Up/Down: move selection between lyric lines
      if (e.key === "ArrowUp" || e.key === "ArrowDown") {
        e.preventDefault();
        if (lyricLineIndices.length === 0) return;
        if (!selectedParsed) {
          const first = formatSlotKey(lyricLineIndices[0], 0, 0);
          setSelectedSlot(first);
          scrollSlotIntoView(first);
          return;
        }
        const curLinePos = lyricLineIndices.indexOf(selectedParsed.lineIdx);
        const nextLinePos =
          curLinePos + (e.key === "ArrowUp" ? -1 : 1);
        if (nextLinePos < 0 || nextLinePos >= lyricLineIndices.length) return;
        const targetLineIdx = lyricLineIndices[nextLinePos];
        const targetWords = (lines[targetLineIdx] || "").trim().split(/\s+/);
        const targetWordIdx = Math.min(
          selectedParsed.wordIdx,
          Math.max(0, targetWords.length - 1)
        );
        const nextKey = formatSlotKey(targetLineIdx, targetWordIdx, 0);
        setSelectedSlot(nextKey);
        scrollSlotIntoView(nextKey);
        return;
      }

      // Tab / Shift+Tab: jump across words
      if (e.key === "Tab" && selectedParsed) {
        e.preventDefault();
        const wordStartKey = formatSlotKey(
          selectedParsed.lineIdx,
          selectedParsed.wordIdx,
          0
        );
        const idx = allWordStartSlots.indexOf(wordStartKey);
        const nextIdx = idx + (e.shiftKey ? -1 : 1);
        if (idx !== -1 && nextIdx >= 0 && nextIdx < allWordStartSlots.length) {
          const nextKey = allWordStartSlots[nextIdx];
          setSelectedSlot(nextKey);
          scrollSlotIntoView(nextKey);
        }
        return;
      }

      // Backspace / Delete: remove chord from selected slot
      if (
        (e.key === "Backspace" || e.key === "Delete") &&
        selectedSlot &&
        song.chords[selectedSlot]
      ) {
        e.preventDefault();
        onUpdateChord(selectedSlot, "");
        return;
      }

      // Enter: edit the selected badge inline
      if (e.key === "Enter" && selectedSlot) {
        e.preventDefault();
        openInlineEditor(selectedSlot);
        return;
      }

      // Just start typing a chord (a-g, A-G, #, b) on a selected badge to edit inline immediately!
      if (
        selectedSlot &&
        !isMod &&
        !e.altKey &&
        e.key.length === 1 &&
        /^[a-gA-G#]$/.test(e.key)
      ) {
        e.preventDefault();
        const firstChar = /^[a-g]$/.test(e.key) ? e.key.toUpperCase() : e.key;
        openInlineEditor(selectedSlot, firstChar);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [
    editMode,
    editorMode,
    inlineEditSlot,
    selectedSlot,
    selectedParsed,
    activeBrush,
    eraserActive,
    canUndo,
    canRedo,
    onUndo,
    onRedo,
    onUpdateChord,
    song.chords,
    lines,
    lyricLineIndices,
    allWordStartSlots,
    getLineSlots,
    jumpToAdjacentStanza,
    stepSelectedSlot,
    scrollSlotIntoView,
    openInlineEditor,
    commitInlineEditor,
  ]);

  const handleNotepadChange = (nextVal: string) => {
    setNotepadDraft(nextVal);
    setNotepadDirty(true);
  };

  const commitNotepadDraft = (exitAfter = false) => {
    if (editorMode === "notepad" && notepadDirty) {
      // Save exact free-form Notepad text (chords, spaces, lyrics, and Note: cues!) directly into song.lyrics
      onApplyBracketEdit(notepadDraft.replace(/\r\n/g, "\n"), {});
      setNotepadDirty(false);
    }
    if (exitAfter) onExitEditMode();
  };

  const insertTextInNotepad = (text: string) => {
    const el = notepadRef.current;
    if (!el) {
      handleNotepadChange(`${notepadDraft}${text}`);
      return;
    }
    const start = el.selectionStart ?? notepadDraft.length;
    const end = el.selectionEnd ?? notepadDraft.length;
    const nextVal =
      notepadDraft.slice(0, start) + text + notepadDraft.slice(end);
    handleNotepadChange(nextVal);
    requestAnimationFrame(() => {
      el.focus();
      const pos = start + text.length;
      el.setSelectionRange(pos, pos);
    });
  };

  const handleGraphemeTap = (slotKey: string) => {
    if (!editMode) return;
    if (inlineEditSlot && inlineEditSlot !== slotKey) {
      commitInlineEditor();
    }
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

  const findNearestSlotAtPoint = (x: number, y: number): string | null => {
    const elements = document.elementsFromPoint(x, y);
    for (const el of elements) {
      if (el instanceof HTMLElement && el.dataset.graphemeSlot) {
        return el.dataset.graphemeSlot;
      }
    }
    if (!sheetRef.current) return null;
    const candidates = sheetRef.current.querySelectorAll<HTMLElement>(
      "[data-grapheme-slot]"
    );
    let bestKey: string | null = null;
    let bestScore = Infinity;
    for (const el of candidates) {
      const rect = el.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const dy = Math.abs(y - cy);
      if (dy > 64) continue;
      const dx = Math.abs(x - cx);
      const score = dx + dy * 2.5;
      if (score < bestScore) {
        bestScore = score;
        bestKey = el.dataset.graphemeSlot || null;
      }
    }
    return bestKey;
  };

  // Drag-to-slide chord badges across grapheme units using Pointer Events
  const handleChordPointerDown = (
    e: React.PointerEvent<HTMLSpanElement>,
    fromSlotKey: string,
    chord: string
  ) => {
    if (!editMode) return;
    e.preventDefault();
    e.stopPropagation();
    if (inlineEditSlot && inlineEditSlot !== fromSlotKey) {
      commitInlineEditor();
    }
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
    const isDragging = current.dragging || dist > 4;
    if (!isDragging) return;

    const foundSlot = findNearestSlotAtPoint(e.clientX, e.clientY) ?? current.hoverSlotKey;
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
      onUpdateChord(current.fromSlotKey, activeBrush);
      setSelectedSlot(current.fromSlotKey);
    }

    dragRef.current = null;
    setDragState(null);
  };

  const renderInlineInput = (slotKey: string) => (
    <input
      ref={inlineInputRef}
      type="text"
      className="inline-floating-chord-input"
      value={inlineDraft}
      maxLength={16}
      autoComplete="off"
      autoCorrect="off"
      autoCapitalize="none"
      spellCheck={false}
      onClick={(e) => e.stopPropagation()}
      onPointerDown={(e) => e.stopPropagation()}
      onChange={(e) => setInlineDraft(e.target.value)}
      onKeyDown={(e) => {
        e.stopPropagation();
        const isMod = e.metaKey || e.ctrlKey;
        if (isMod && (e.key === "Backspace" || e.key === "Delete")) {
          e.preventDefault();
          onUpdateChord(slotKey, "");
          setInlineEditSlot(null);
          setInlineDraft("");
          setSelectedSlot(slotKey);
        } else if (isMod && e.key === "Enter") {
          e.preventDefault();
          commitInlineEditor({ jumpStanzaDir: e.shiftKey ? -1 : 1 });
        } else if (e.key === "Enter") {
          e.preventDefault();
          commitInlineEditor();
        } else if (e.key === "Escape") {
          e.preventDefault();
          setInlineEditSlot(null);
          setInlineDraft("");
        } else if (e.key === "Tab") {
          e.preventDefault();
          commitInlineEditor({ moveWordDir: e.shiftKey ? -1 : 1 });
        }
      }}
      onBlur={() => {
        if (inlineEditSlot === slotKey) {
          commitInlineEditor();
        }
      }}
    />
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
          const isReadFocused = !editMode && readStanzaIdx === stanza.id;

          return (
            <div
              key={stanza.id}
              data-stanza-id={stanza.id}
              className={`stanza-block ${
                isReadFocused ? "read-stanza-focused" : ""
              }`}
            >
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
                  if (interactive) return null;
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
                              const isInlineOpen =
                                interactive && inlineEditSlot === gSlotKey;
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
                                  onDoubleClick={(e) => {
                                    if (!interactive) return;
                                    e.stopPropagation();
                                    openInlineEditor(gSlotKey);
                                  }}
                                >
                                  {isInlineOpen ? (
                                    renderInlineInput(gSlotKey)
                                  ) : chordVal ? (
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
                                      onDoubleClick={(e) => {
                                        if (!interactive) return;
                                        e.stopPropagation();
                                        openInlineEditor(gSlotKey);
                                      }}
                                    >
                                      {chordVal}
                                    </span>
                                  ) : null}
                                  {interactive && isSelected && !isInlineOpen && !chordVal && (
                                    <span
                                      className="chord-notepad-cursor"
                                      aria-hidden="true"
                                    />
                                  )}
                                  {interactive &&
                                    !isInlineOpen &&
                                    !chordVal &&
                                    !isSelected &&
                                    gIdx === 0 &&
                                    wordChords.length === 0 && (
                                      <span
                                        className="chord-plus-hint faint-guide"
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
                              const isEndInlineOpen =
                                interactive && inlineEditSlot === endSlotKey;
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
                                  onDoubleClick={(e) => {
                                    if (!interactive) return;
                                    e.stopPropagation();
                                    openInlineEditor(endSlotKey);
                                  }}
                                >
                                  {isEndInlineOpen ? (
                                    renderInlineInput(endSlotKey)
                                  ) : endChord ? (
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
                                      onDoubleClick={(e) => {
                                        if (!interactive) return;
                                        e.stopPropagation();
                                        openInlineEditor(endSlotKey);
                                      }}
                                    >
                                      {endChord}
                                    </span>
                                  ) : interactive && isEndSelected ? (
                                    <span
                                      className="chord-notepad-cursor"
                                      aria-hidden="true"
                                    />
                                  ) : null}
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

  const renderNotepadSheet = (
    rawText: string,
    applyTranspose: boolean
  ) => {
    const preparedText = applyTranspose
      ? transposeNotepadLyrics(rawText, transposeSteps, song.key)
      : rawText;
    const sheetLines = preparedText.replace(/\r\n/g, "\n").split("\n");

    return (
      <div
        className={`notepad-reader cols-${columns}`}
        style={
          {
            "--lyric-size": `${lyricSize}px`,
            "--chord-size": `${chordSize}px`,
          } as React.CSSProperties
        }
      >
        {sheetLines.map((line, idx) => {
          const trimmed = line.trim();
          if (!trimmed) {
            return <div key={idx} className="notepad-blank-line" />;
          }
          if (/^\[[^\]\[]+\]$/.test(trimmed)) {
            return (
              <div key={idx} className="section-heading notepad-section-line">
                {trimmed.slice(1, -1)}
              </div>
            );
          }
          if (isNoteLine(line)) {
            return (
              <div key={idx} className="notepad-note-line">
                {line}
              </div>
            );
          }
          if (isChordLineWithCues(line)) {
            if (!showChords) return null;
            return (
              <div key={idx} className="notepad-chord-line">
                {applyTranspose
                  ? transposeNotepadLine(line, transposeSteps, displayKey)
                  : line}
              </div>
            );
          }
          return (
            <div key={idx} className="notepad-lyric-line">
              {line}
            </div>
          );
        })}
      </div>
    );
  };

  if (!editMode) {
    if (isNotepadSong) {
      return renderNotepadSheet(song.lyrics, true);
    }
    return renderSheetContent(song.lyrics, displayChords, false);
  }

  return (
    <div className="chord-editor-wrapper">
      {editorMode === "notepad" ? (
        <div className="bracket-split-editor">
          <div className="bracket-pane">
            <div className="bracket-pane-head">
              <span className="palette-label">
                Notepad Editor — type chords, move with Space / Backspace, add Note: lines
              </span>
              {notepadDirty && (
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => commitNotepadDraft(false)}
                >
                  Save Changes
                </button>
              )}
            </div>
            <textarea
              ref={notepadRef}
              className="bracket-textarea notepad-textarea"
              value={notepadDraft}
              onChange={(e) => handleNotepadChange(e.target.value)}
              onKeyDown={(e) => {
                if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s") {
                  e.preventDefault();
                  commitNotepadDraft(false);
                }
              }}
              spellCheck={false}
              autoCorrect="off"
              autoCapitalize="none"
              placeholder={`[Chorus]\nD         G       A7  (hold)\n(अर्द्ध निशामा लिई सुसन्देश,\nNote: slow down on last line`}
            />
          </div>

          <div className="bracket-pane">
            <div className="bracket-pane-head">
              <span className="palette-label">Live Preview</span>
            </div>
            <div className="bracket-preview-box">
              {renderNotepadSheet(notepadDraft, false)}
            </div>
          </div>
        </div>
      ) : (
        <>
          {stanzas.length > 0 && (
            <p className="editor-inline-tip">
              <strong>Visual Mode:</strong> <strong>← → ↑ ↓</strong> move cursor ·{" "}
              <strong>⌘/+</strong> add chord · <strong>Type</strong> to edit ·{" "}
              <strong>Enter</strong> confirm · <strong>⌘+Delete</strong> remove ·{" "}
              <strong>Alt/Shift+← →</strong> slide chord ·{" "}
              <strong>⌘+Enter</strong> next section.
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
          if (inlineEditSlot) commitInlineEditor();
          if (nextMode === "visual" && editorMode === "notepad") {
            const parsed = parseChordsAndLyrics(notepadDraft);
            onApplyBracketEdit(parsed.lyrics, parsed.chords);
            setNotepadDirty(false);
          } else if (nextMode === "notepad" && editorMode === "visual") {
            setNotepadDraft(buildInitialNotepadText());
            setNotepadDirty(false);
          }
          setEditorMode(nextMode);
        }}
        activeBrush={activeBrush}
        eraserActive={eraserActive}
        onSelectBrush={(chord) => {
          if (editorMode === "notepad") {
            if (chord) insertTextInNotepad(`${chord} `);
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
        onInsertNote={() => {
          insertTextInNotepad("\nNote: ");
        }}
        onApplyCustomChord={(text) => {
          if (editorMode === "notepad") {
            insertTextInNotepad(`${text} `);
            return;
          }
          setEraserActive(false);
          setActiveBrush(text);
          if (selectedSlot) {
            onUpdateChord(selectedSlot, text);
          }
        }}
        canNudgeLeft={canNudgeLeft}
        canNudgeRight={canNudgeRight}
        onNudgeLeft={() => stepSelectedSlot(-1, true)}
        onNudgeRight={() => stepSelectedSlot(1, true)}
        canUndo={canUndo}
        canRedo={canRedo}
        onUndo={onUndo}
        onRedo={onRedo}
        onDone={() => {
          if (inlineEditSlot) commitInlineEditor();
          commitNotepadDraft(true);
        }}
      />
    </div>
  );
};
