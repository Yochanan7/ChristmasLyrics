import React, { useMemo, useState } from "react";
import {
  Check,
  ChevronLeft,
  ChevronRight,
  ClipboardPaste,
  Columns2,
  Copy,
  ListPlus,
  Maximize2,
  Minimize2,
  Music,
  Pencil,
  Plus,
  RotateCcw,
  Save,
  Search,
} from "lucide-react";
import {
  AccidentalPref,
  Category,
  DisplayPreferences,
  Song,
  SongViewMode,
} from "../types";
import {
  computeEffectiveTranspose,
  getAllKeysForMode,
  getSemitoneDiff,
  isMinorKey,
  transposeChordsMap,
  transposeKey,
} from "../utils/chords";
import { formatSongForCopy } from "../utils/chordParser";
import { EditableChordSheet } from "./EditableChordSheet";

interface CategorySongsViewProps {
  category: Category;
  allCategories: Category[];
  songs: Song[];
  selectedSongId: string | null;
  isAdmin: boolean;
  isFullscreen: boolean;
  onEnterFullscreen: () => void;
  onExitFullscreen: () => void;
  displayPrefs: DisplayPreferences;
  transposeSteps: number;
  capoFret: number;
  editChordsMode: boolean;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onToggleEditChords: () => void;
  onUpdateDisplayPrefs: (patch: Partial<DisplayPreferences>) => void;
  onSelectSong: (songId: string | null) => void;
  onCopySetlist: () => void;
  copiedSetlist: boolean;
  onAddSong: () => void;
  onBulkImport: () => void;
  onEditSong: (song: Song) => void;
  onUpdateSongField: (songId: string, patch: Partial<Song>) => void;
  onUpdateChord: (songId: string, slotKey: string, chord: string) => void;
  onMoveChord: (
    songId: string,
    fromSlotKey: string,
    toSlotKey: string,
    chord: string
  ) => void;
  onReplaceChords: (songId: string, nextChords: Record<string, string>) => void;
  onApplyBracketEdit: (
    songId: string,
    nextLyrics: string,
    nextChords: Record<string, string>
  ) => void;
  onTransposeTemp: (songId: string, delta: number) => void;
  onSetTransposeTemp: (songId: string, steps: number) => void;
  onSetCapoFret: (songId: string, fret: number) => void;
  onResetTransposeTemp: (songId: string) => void;
  onCommitTransposeAdmin: (songId: string, semitones: number) => void;
  onMoveSong: (songId: string, newCategoryId: string) => void;
  onNotify: (message: string) => void;
  onEditCategory: () => void;
}

export const CategorySongsView: React.FC<CategorySongsViewProps> = ({
  category,
  allCategories,
  songs,
  selectedSongId,
  isAdmin,
  isFullscreen,
  onEnterFullscreen,
  onExitFullscreen,
  displayPrefs,
  transposeSteps,
  capoFret,
  editChordsMode,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  onToggleEditChords,
  onUpdateDisplayPrefs,
  onSelectSong,
  onCopySetlist,
  copiedSetlist,
  onAddSong,
  onBulkImport,
  onEditSong,
  onUpdateSongField,
  onUpdateChord,
  onMoveChord,
  onReplaceChords,
  onApplyBracketEdit,
  onTransposeTemp,
  onSetTransposeTemp,
  onSetCapoFret,
  onResetTransposeTemp,
  onCommitTransposeAdmin,
  onMoveSong,
  onNotify,
  onEditCategory,
}) => {
  const [localFilter, setLocalFilter] = useState("");
  const [viewMode, setViewMode] = useState<SongViewMode>("chords");
  const [copiedLyrics, setCopiedLyrics] = useState(false);

  const sortedSongs = useMemo(
    () => [...songs].sort((a, b) => a.sn - b.sn),
    [songs]
  );

  const filteredSongs = useMemo(() => {
    const q = localFilter.trim().toLowerCase();
    if (!q) return sortedSongs;
    return sortedSongs.filter(
      (s) =>
        String(s.sn) === q ||
        `sn ${s.sn}`.includes(q) ||
        `#${s.sn}` === q ||
        s.title.toLowerCase().includes(q) ||
        (s.shortLabel || "").toLowerCase().includes(q) ||
        (s.number || "").toLowerCase().includes(q) ||
        s.artist.toLowerCase().includes(q) ||
        s.key.toLowerCase().includes(q) ||
        (s.beat || "").toLowerCase().includes(q)
    );
  }, [sortedSongs, localFilter]);

  const activeSong =
    sortedSongs.find((s) => s.id === selectedSongId) || sortedSongs[0] || null;

  const activeIndex = activeSong
    ? filteredSongs.findIndex((s) => s.id === activeSong.id)
    : -1;

  const prevSong = activeIndex > 0 ? filteredSongs[activeIndex - 1] : null;
  const nextSong =
    activeIndex >= 0 && activeIndex < filteredSongs.length - 1
      ? filteredSongs[activeIndex + 1]
      : null;

  const accidentalPref: AccidentalPref = displayPrefs.accidentalPref || "auto";
  const effectiveTranspose = computeEffectiveTranspose(transposeSteps, capoFret);

  const soundingKey = activeSong
    ? transposeKey(activeSong.key, transposeSteps, accidentalPref)
    : "";

  const transposed = useMemo(() => {
    if (!activeSong) {
      return { key: "", chords: {} as Record<string, string> };
    }
    if (isAdmin && editChordsMode) {
      return { key: activeSong.key, chords: activeSong.chords };
    }
    return transposeChordsMap(
      activeSong.chords,
      effectiveTranspose,
      activeSong.key,
      accidentalPref
    );
  }, [activeSong, effectiveTranspose, accidentalPref, isAdmin, editChordsMode]);

  const displayKey = activeSong
    ? isAdmin && editChordsMode
      ? activeSong.key
      : transposed.key
    : "";

  const availableKeys = useMemo(() => {
    if (!activeSong?.key) return getAllKeysForMode(false);
    return getAllKeysForMode(isMinorKey(activeSong.key));
  }, [activeSong?.key]);

  const selectedKeyOption = useMemo(() => {
    if (!soundingKey) return "";
    const exact = availableKeys.find((k) => k === soundingKey);
    if (exact) return exact;
    return (
      availableKeys.find((k) => getSemitoneDiff(soundingKey, k) === 0) ||
      availableKeys[0]
    );
  }, [soundingKey, availableKeys]);

  const hasKeyOrCapoChange = transposeSteps !== 0 || capoFret > 0;

  const handleCopyLyrics = async () => {
    if (!activeSong) return;
    const text = formatSongForCopy(
      `SN #${activeSong.sn} — ${
        activeSong.shortLabel
          ? `${activeSong.shortLabel} (${activeSong.title})`
          : activeSong.title
      }${capoFret > 0 ? ` [Capo ${capoFret}]` : ""}`,
      activeSong.lyrics,
      transposed.chords,
      displayPrefs.showChords
    );
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement("textarea");
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      ta.remove();
    }
    setCopiedLyrics(true);
    onNotify(displayPrefs.showChords ? "Chords & lyrics copied" : "Lyrics copied");
    window.setTimeout(() => setCopiedLyrics(false), 1800);
  };

  if (isFullscreen && activeSong) {
    return (
      <div
        className="fullscreen-stage"
        role="region"
        aria-label="Full screen chords and lyrics"
      >
        <button
          type="button"
          className="btn btn-secondary fullscreen-exit-btn"
          onClick={onExitFullscreen}
          title="Exit Full Screen (Esc)"
        >
          <Minimize2 size={15} />
          <span>Exit</span>
        </button>

        <div className="fullscreen-sheet-container">
          <EditableChordSheet
            song={activeSong}
            displayKey={displayKey}
            displayChords={transposed.chords}
            showChords={displayPrefs.showChords}
            editMode={false}
            columns={displayPrefs.columns}
            lyricSize={displayPrefs.lyricSize}
            chordSize={displayPrefs.chordSize}
            canUndo={false}
            canRedo={false}
            onUndo={() => {}}
            onRedo={() => {}}
            onExitEditMode={() => {}}
            onUpdateChord={() => {}}
            onMoveChord={() => {}}
            onReplaceChords={() => {}}
            onApplyBracketEdit={() => {}}
          />
        </div>
      </div>
    );
  }

  return (
    <div
      className={`setlist-screen ${
        selectedSongId ? "has-selection" : "list-view"
      } ${isAdmin && editChordsMode ? "is-chord-editing" : ""}`}
    >
      <div
        className={`paper-workspace with-sidebar ${
          selectedSongId ? "has-selection" : "list-view"
        }`}
      >
        <aside className="paper-sidebar" aria-label="Setlist index">
          <div className="setlist-category-card">
            <div className="setlist-cat-head">
              <div>
                <div className="cat-badges">
                  <span className="badge-primary">Setlist</span>
                  <span className="badge-count">{sortedSongs.length} songs</span>
                </div>
                <h2 className="cat-title">{category.name}</h2>
                {category.description && (
                  <p className="cat-desc">{category.description}</p>
                )}
              </div>
              {isAdmin && (
                <button
                  type="button"
                  className="btn btn-icon btn-secondary"
                  title="Edit category"
                  aria-label="Edit category"
                  onClick={onEditCategory}
                >
                  <Pencil size={15} />
                </button>
              )}
            </div>
          </div>

          <div className="sidebar-search-wrap">
            <Search size={15} className="search-icon" />
            <input
              type="search"
              className="search-input sidebar-search-input"
              value={localFilter}
              onChange={(e) => setLocalFilter(e.target.value)}
              placeholder="Filter SN #, title, भजन, key..."
              aria-label="Filter songs in setlist"
            />
          </div>

          <div className="sidebar-list">
            {filteredSongs.length === 0 ? (
              <div className="empty-sidebar-msg">
                No songs match &ldquo;{localFilter}&rdquo;.
              </div>
            ) : (
              filteredSongs.map((song) => {
                const displayTitle =
                  song.type === "Bhajan" && song.shortLabel
                    ? song.shortLabel
                    : song.title;

                return (
                  <button
                    key={song.id}
                    type="button"
                    className={`song-row-card ${
                      activeSong?.id === song.id && selectedSongId ? "active" : ""
                    }`}
                    onClick={() => onSelectSong(song.id)}
                  >
                    <div className="song-row-head">
                      <span className="song-row-sn">SN {song.sn}</span>
                      <span className="song-row-title">{displayTitle}</span>
                    </div>

                    <div className="song-row-pills">
                      {song.type === "Bhajan" && song.number ? (
                        <span className="meta-pill">Bhajan {song.number}</span>
                      ) : song.artist ? (
                        <span className="sidebar-artist">{song.artist}</span>
                      ) : null}

                      {song.key && (
                        <span className="meta-pill pill-blue">{song.key}</span>
                      )}
                      {song.beat && (
                        <span className="meta-pill">{song.beat}</span>
                      )}
                      {song.pendingLyrics && (
                        <span className="meta-pill pill-red">Pending</span>
                      )}
                    </div>
                  </button>
                );
              })
            )}
          </div>

          <div className="drawer-footer">
            {isAdmin && (
              <>
                <button
                  type="button"
                  className="btn btn-primary"
                  style={{ flex: 1 }}
                  onClick={onAddSong}
                >
                  <Plus size={15} /> Add Song
                </button>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={onBulkImport}
                  title="Bulk import song list"
                >
                  <ListPlus size={15} /> Bulk
                </button>
              </>
            )}
            <button
              type="button"
              className="btn btn-secondary"
              style={!isAdmin ? { flex: 1 } : undefined}
              onClick={onCopySetlist}
              title="Copy setlist"
            >
              {copiedSetlist ? <Check size={15} /> : <Copy size={15} />}
              {!isAdmin && (
                <span>{copiedSetlist ? "Copied Setlist" : "Copy Setlist"}</span>
              )}
            </button>
          </div>
        </aside>

        <main className="paper-stage">
          <article className="paper-page">
            {!activeSong ? (
              <div className="empty-state">
                <Music size={32} />
                <div>No songs in {category.name} yet.</div>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={onAddSong}
                >
                  <Plus size={16} /> Add First Song
                </button>
              </div>
            ) : (
              <>
                <div className="paper-header">
                  <div className="paper-title-group">
                    <div className="paper-sn-row">
                      <span className="sn-hero-badge">SN #{activeSong.sn}</span>
                      {activeSong.number && (
                        <span className="meta-pill">
                          Bhajan {activeSong.number}
                        </span>
                      )}
                      {activeSong.type && (
                        <span className="meta-pill">{activeSong.type}</span>
                      )}
                      {capoFret > 0 && displayKey && (
                        <span className="capo-shape-badge">
                          Capo {capoFret} · Play {displayKey}
                        </span>
                      )}
                    </div>
                    <h1 className="paper-song-title">
                      {activeSong.shortLabel || activeSong.title}
                    </h1>
                    <span className="paper-song-sub">
                      {[
                        activeSong.shortLabel &&
                        activeSong.shortLabel !== activeSong.title
                          ? activeSong.title
                          : "",
                        activeSong.artist,
                        activeSong.language,
                      ]
                        .filter(Boolean)
                        .join(" • ")}
                    </span>
                  </div>

                  <div className="paper-meta-strip">
                    <div className="transpose-box" aria-label="Key, transpose, and capo controls">
                      <label className="transpose-select-wrap">
                        <span className="transpose-tag">Key</span>
                        <select
                          aria-label="Select target key"
                          className="transpose-select"
                          value={selectedKeyOption}
                          disabled={!activeSong.key}
                          onChange={(e) => {
                            const target = e.target.value;
                            const diff = getSemitoneDiff(activeSong.key, target);
                            onSetTransposeTemp(activeSong.id, diff);
                          }}
                        >
                          {!activeSong.key && <option value="">—</option>}
                          {availableKeys.map((k) => (
                            <option key={k} value={k}>
                              {k}
                            </option>
                          ))}
                        </select>
                      </label>

                      <div className="transpose-btns">
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => onTransposeTemp(activeSong.id, -1)}
                          title="Transpose down 1 semitone"
                        >
                          −1
                        </button>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => onTransposeTemp(activeSong.id, 1)}
                          title="Transpose up 1 semitone"
                        >
                          +1
                        </button>
                      </div>

                      <label className="transpose-select-wrap">
                        <span className="transpose-tag">Capo</span>
                        <select
                          aria-label="Select capo fret"
                          className="transpose-select"
                          value={capoFret}
                          onChange={(e) =>
                            onSetCapoFret(
                              activeSong.id,
                              Number.parseInt(e.target.value, 10) || 0
                            )
                          }
                        >
                          <option value={0}>Off</option>
                          {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((fret) => (
                            <option key={fret} value={fret}>
                              Fret {fret}
                            </option>
                          ))}
                        </select>
                      </label>

                      <div
                        className="spelling-toggle"
                        role="group"
                        aria-label="Chord accidental spelling"
                      >
                        {(
                          [
                            { id: "auto", label: "Auto" },
                            { id: "sharp", label: "♯" },
                            { id: "flat", label: "♭" },
                          ] as const
                        ).map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            className={`spelling-btn ${
                              accidentalPref === opt.id ? "active" : ""
                            }`}
                            onClick={() =>
                              onUpdateDisplayPrefs({ accidentalPref: opt.id })
                            }
                            title={`Spell accidentals as ${opt.id}`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>

                      {hasKeyOrCapoChange && (
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => onResetTransposeTemp(activeSong.id)}
                          title="Reset key and capo to original"
                        >
                          <RotateCcw size={13} />
                        </button>
                      )}

                      {isAdmin && transposeSteps !== 0 && (
                        <button
                          type="button"
                          className="btn btn-blue btn-sm"
                          onClick={() =>
                            onCommitTransposeAdmin(
                              activeSong.id,
                              transposeSteps
                            )
                          }
                          title="Save sounding key & chords permanently for everyone"
                        >
                          <Save size={13} />
                          <span>Save Key</span>
                        </button>
                      )}
                    </div>

                    {isAdmin ? (
                      <>
                        <label className="paper-meta-chip key-chip">
                          <span>Base</span>
                          <input
                            type="text"
                            value={activeSong.key}
                            maxLength={8}
                            placeholder="—"
                            onChange={(e) =>
                              onUpdateSongField(activeSong.id, {
                                key: e.target.value,
                              })
                            }
                          />
                        </label>
                        <label className="paper-meta-chip">
                          <span>Beat</span>
                          <input
                            type="text"
                            value={activeSong.beat || ""}
                            maxLength={10}
                            placeholder="—"
                            onChange={(e) =>
                              onUpdateSongField(activeSong.id, {
                                beat: e.target.value,
                              })
                            }
                          />
                        </label>
                      </>
                    ) : (
                      activeSong.beat && (
                        <span className="paper-meta-chip">
                          Beat: <strong>{activeSong.beat}</strong>
                        </span>
                      )
                    )}
                  </div>
                </div>

                <div className="reader-subtoolbar">
                  <div className="reader-subtoolbar-left">
                    <button
                      type="button"
                      className={`btn btn-sm ${
                        viewMode === "notes" ? "btn-yellow" : "btn-secondary"
                      }`}
                      onClick={() =>
                        setViewMode(viewMode === "notes" ? "chords" : "notes")
                      }
                    >
                      {viewMode === "notes" ? "Back to Song" : "Rehearsal Notes"}
                    </button>

                    <button
                      type="button"
                      className="btn btn-secondary btn-sm reader-advanced-control"
                      onClick={() =>
                        onUpdateDisplayPrefs({
                          columns: displayPrefs.columns === 2 ? 1 : 2,
                        })
                      }
                      title="Toggle 1 or 2 page columns"
                    >
                      <Columns2 size={14} />
                      <span>{displayPrefs.columns} Col</span>
                    </button>

                    <button
                      type="button"
                      className={`btn btn-sm ${
                        copiedLyrics ? "btn-yellow" : "btn-secondary"
                      }`}
                      onClick={handleCopyLyrics}
                    >
                      {copiedLyrics ? <Check size={14} /> : <Copy size={14} />}
                      <span>{copiedLyrics ? "Copied" : "Copy"}</span>
                    </button>

                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={onEnterFullscreen}
                      title="Full screen (chords & lyrics only)"
                    >
                      <Maximize2 size={14} />
                      <span>Full Screen</span>
                    </button>
                  </div>

                  {isAdmin && (
                    <div className="reader-subtoolbar-right">
                      {displayPrefs.showChords && viewMode === "chords" && (
                        <button
                          type="button"
                          className={`btn btn-sm ${
                            editChordsMode ? "btn-primary" : "btn-blue"
                          }`}
                          onClick={onToggleEditChords}
                        >
                          <Pencil size={14} />
                          <span>
                            {editChordsMode
                              ? "Done Placing Chords"
                              : "Add / Edit Chords"}
                          </span>
                        </button>
                      )}
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => onEditSong(activeSong)}
                      >
                        <Pencil size={14} />
                        <span>Edit Song</span>
                      </button>
                    </div>
                  )}
                </div>

                {activeSong.pendingLyrics && viewMode !== "notes" ? (
                  <div className="empty-state" style={{ margin: "auto 0" }}>
                    <ClipboardPaste size={36} />
                    <div style={{ fontSize: 18, fontWeight: 700 }}>
                      SN #{activeSong.sn} —{" "}
                      {activeSong.shortLabel || activeSong.title}
                    </div>
                    <div>
                      Lyrics pending.{" "}
                      {isAdmin
                        ? "Click Edit Song below to add lyrics & chords."
                        : "Administrator will add lyrics soon."}
                    </div>
                    {isAdmin && (
                      <button
                        type="button"
                        className="btn btn-primary"
                        onClick={() => onEditSong(activeSong)}
                      >
                        <ClipboardPaste size={16} />
                        <span>Add Lyrics &amp; Chords</span>
                      </button>
                    )}
                  </div>
                ) : viewMode === "notes" ? (
                  <div className="sheet-body">
                    <div className="field">
                      <label htmlFor="chord-notes-area">
                        Chord Progression &amp; Rehearsal Notes
                      </label>
                      {isAdmin ? (
                        <textarea
                          id="chord-notes-area"
                          className="notes-editor"
                          value={activeSong.chordNotes}
                          onChange={(e) =>
                            onUpdateSongField(activeSong.id, {
                              chordNotes: e.target.value,
                            })
                          }
                          placeholder="Write chord progressions, transitions, capo notes..."
                        />
                      ) : (
                        <div className="notes-readonly">
                          {activeSong.chordNotes ||
                            "No rehearsal notes added for this song yet."}
                        </div>
                      )}
                    </div>
                  </div>
                ) : (
                  <EditableChordSheet
                    song={activeSong}
                    displayKey={displayKey}
                    displayChords={transposed.chords}
                    showChords={displayPrefs.showChords}
                    editMode={isAdmin && editChordsMode}
                    columns={displayPrefs.columns}
                    lyricSize={displayPrefs.lyricSize}
                    chordSize={displayPrefs.chordSize}
                    canUndo={canUndo}
                    canRedo={canRedo}
                    onUndo={onUndo}
                    onRedo={onRedo}
                    onExitEditMode={onToggleEditChords}
                    onUpdateChord={(slotKey, chord) =>
                      onUpdateChord(activeSong.id, slotKey, chord)
                    }
                    onMoveChord={(fromSlot, toSlot, chord) =>
                      onMoveChord(activeSong.id, fromSlot, toSlot, chord)
                    }
                    onReplaceChords={(nextChords) =>
                      onReplaceChords(activeSong.id, nextChords)
                    }
                    onApplyBracketEdit={(nextLyrics, nextChords) =>
                      onApplyBracketEdit(activeSong.id, nextLyrics, nextChords)
                    }
                    onNotify={onNotify}
                  />
                )}

                <footer className="paper-footer-nav">
                  <button
                    type="button"
                    className="btn btn-secondary"
                    disabled={!prevSong}
                    onClick={() => prevSong && onSelectSong(prevSong.id)}
                  >
                    <ChevronLeft size={16} />
                    <span>
                      {prevSong
                        ? `SN ${prevSong.sn}: ${
                            prevSong.shortLabel || prevSong.title
                          }`
                        : "First Song"}
                    </span>
                  </button>

                  <span className="paper-page-num">
                    {activeIndex >= 0
                      ? `SN #${activeSong.sn} (${activeIndex + 1} of ${
                          filteredSongs.length
                        })`
                      : ""}
                    {isAdmin && allCategories.length > 1 && (
                      <>
                        {" • "}
                        <select
                          aria-label="Move song to category"
                          value={activeSong.categoryId}
                          onChange={(e) =>
                            onMoveSong(activeSong.id, e.target.value)
                          }
                          className="inline-cat-select"
                        >
                          {allCategories.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.name}
                            </option>
                          ))}
                        </select>
                      </>
                    )}
                  </span>

                  <button
                    type="button"
                    className="btn btn-secondary"
                    disabled={!nextSong}
                    onClick={() => nextSong && onSelectSong(nextSong.id)}
                  >
                    <span>
                      {nextSong
                        ? `SN ${nextSong.sn}: ${
                            nextSong.shortLabel || nextSong.title
                          }`
                        : "Last Song"}
                    </span>
                    <ChevronRight size={16} />
                  </button>
                </footer>
              </>
            )}
          </article>
        </main>
      </div>
    </div>
  );
};
