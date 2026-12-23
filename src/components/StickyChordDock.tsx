import React, { useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Eraser,
  FileText,
  MousePointerClick,
  Redo2,
  StickyNote,
  Undo2,
} from "lucide-react";

export type ChordEditorMode = "notepad" | "visual";

interface StickyChordDockProps {
  songKey: string;
  diatonicPalette: string[];
  editorMode: ChordEditorMode;
  onChangeEditorMode: (mode: ChordEditorMode) => void;
  activeBrush: string | null;
  eraserActive: boolean;
  onSelectBrush: (chord: string | null) => void;
  onToggleEraser: () => void;
  onInsertNote: () => void;
  onApplyCustomChord: (chord: string) => void;
  canNudgeLeft: boolean;
  canNudgeRight: boolean;
  onNudgeLeft: () => void;
  onNudgeRight: () => void;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onDone: () => void;
}

export const StickyChordDock: React.FC<StickyChordDockProps> = ({
  songKey,
  diatonicPalette,
  editorMode,
  onChangeEditorMode,
  activeBrush,
  eraserActive,
  onSelectBrush,
  onToggleEraser,
  onInsertNote,
  onApplyCustomChord,
  canNudgeLeft,
  canNudgeRight,
  onNudgeLeft,
  onNudgeRight,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  onDone,
}) => {
  const [customChord, setCustomChord] = useState("");

  const handleCustomSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = customChord.trim();
    if (!cleaned) return;
    onApplyCustomChord(cleaned);
    setCustomChord("");
  };

  return (
    <div
      className="sticky-chord-dock"
      role="toolbar"
      aria-label="Chord and notes editor dock"
    >
      <div className="dock-inner">
        <div className="dock-row dock-row-top">
          <div className="dock-mode-tabs" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={editorMode === "notepad"}
              className={`btn btn-sm ${
                editorMode === "notepad" ? "btn-blue" : "btn-secondary"
              }`}
              onClick={() => onChangeEditorMode("notepad")}
            >
              <FileText size={14} />
              <span>Notepad</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={editorMode === "visual"}
              className={`btn btn-sm ${
                editorMode === "visual" ? "btn-blue" : "btn-secondary"
              }`}
              onClick={() => onChangeEditorMode("visual")}
            >
              <MousePointerClick size={14} />
              <span>Visual</span>
            </button>
          </div>

          <div className="dock-status-hint">
            {editorMode === "notepad" ? (
              <span>
                Space / Backspace slides chords · type any text or Note:
              </span>
            ) : eraserActive ? (
              <span className="dock-badge badge-eraser">
                Eraser: tap any chord to delete
              </span>
            ) : activeBrush ? (
              <span className="dock-badge badge-brush">
                Brush: {activeBrush} — tap any letter to stamp
              </span>
            ) : (
              <span>Move cursor with arrows · Cmd++ add chord</span>
            )}
          </div>

          <div className="dock-actions-right">
            {editorMode === "visual" && (
              <>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={onNudgeLeft}
                  disabled={!canNudgeLeft}
                  title="Nudge selected chord left 1 letter"
                  aria-label="Nudge chord left"
                >
                  <ArrowLeft size={14} />
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={onNudgeRight}
                  disabled={!canNudgeRight}
                  title="Nudge selected chord right 1 letter"
                  aria-label="Nudge chord right"
                >
                  <ArrowRight size={14} />
                </button>
              </>
            )}

            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={onUndo}
              disabled={!canUndo}
              title="Undo (Ctrl/Cmd+Z)"
              aria-label="Undo"
            >
              <Undo2 size={14} />
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={onRedo}
              disabled={!canRedo}
              title="Redo (Ctrl/Cmd+Shift+Z)"
              aria-label="Redo"
            >
              <Redo2 size={14} />
            </button>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={onDone}
            >
              <Check size={14} />
              <span>Save &amp; Done</span>
            </button>
          </div>
        </div>

        <div className="dock-row dock-row-bottom">
          <div className="dock-palette" aria-label="Chord brush palette">
            <span className="palette-label">
              {songKey ? `${songKey}:` : "Chords:"}
            </span>
            {diatonicPalette.map((chord) => {
              const isSelected =
                editorMode === "visual" && !eraserActive && activeBrush === chord;
              return (
                <button
                  key={chord}
                  type="button"
                  className={`dock-chord-chip ${isSelected ? "active" : ""}`}
                  onClick={() =>
                    onSelectBrush(isSelected ? null : chord)
                  }
                  title={
                    editorMode === "notepad"
                      ? `Insert ${chord} at cursor`
                      : `Stamp ${chord} on any letter`
                  }
                >
                  {chord}
                </button>
              );
            })}

            {editorMode === "notepad" ? (
              <button
                type="button"
                className="dock-chord-chip note-chip"
                onClick={onInsertNote}
                title="Insert a highlighted Note: line at cursor"
              >
                <StickyNote size={13} />
                <span>+ Note</span>
              </button>
            ) : (
              <button
                type="button"
                className={`dock-chord-chip eraser-chip ${
                  eraserActive ? "active" : ""
                }`}
                onClick={onToggleEraser}
                title="Eraser tool: tap any chord badge to remove it"
              >
                <Eraser size={13} />
                <span>Erase</span>
              </button>
            )}
          </div>

          <form className="dock-custom-form" onSubmit={handleCustomSubmit}>
            <input
              type="text"
              className="dock-custom-input"
              value={customChord}
              onChange={(e) => setCustomChord(e.target.value)}
              maxLength={24}
              autoComplete="off"
              autoCorrect="off"
              autoCapitalize="none"
              spellCheck={false}
              placeholder={
                editorMode === "notepad"
                  ? "Insert chord/text..."
                  : "Custom (e.g. D/F#)"
              }
              aria-label="Custom chord or note text"
            />
            <button
              type="submit"
              className="btn btn-blue btn-sm"
              disabled={!customChord.trim()}
            >
              {editorMode === "notepad" ? "Insert" : "Use"}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
