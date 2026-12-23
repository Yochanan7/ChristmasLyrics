import React, { useEffect, useState } from "react";
import { Lock, X } from "lucide-react";
import { Category, Song } from "../types";
import { parseBulkSongList } from "../utils/bulkParser";

interface AdminUnlockModalProps {
  open: boolean;
  onClose: () => void;
  onUnlock: (code: string) => Promise<{ ok: boolean; error?: string }>;
  onSuccess?: () => void;
}

export const AdminUnlockModal: React.FC<AdminUnlockModalProps> = ({
  open,
  onClose,
  onUnlock,
  onSuccess,
}) => {
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (open) {
      setCode("");
      setError(null);
      setSubmitting(false);
    }
  }, [open]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!code.trim() || submitting) return;
    setSubmitting(true);
    setError(null);
    const res = await onUnlock(code.trim());
    setSubmitting(false);
    if (!res.ok) {
      setError(res.error || "Invalid code.");
      return;
    }
    onClose();
    onSuccess?.();
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-card modal-card-sm"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="admin-unlock-title"
      >
        <div className="modal-header">
          <div className="modal-title-with-icon">
            <Lock size={18} />
            <h3 id="admin-unlock-title">Administrator Access</h3>
          </div>
          <button
            type="button"
            className="btn btn-icon"
            onClick={onClose}
            aria-label="Close modal"
          >
            <X size={18} />
          </button>
        </div>

        <form className="modal-form" onSubmit={handleSubmit}>
          <p className="modal-desc">
            Enter the choir administrator passcode to unlock adding songs,
            editing lyrics, placing chords above words, and saving updates for
            everyone.
          </p>

          <div className="field">
            <label htmlFor="admin-passcode-input">Administrator Code</label>
            <input
              id="admin-passcode-input"
              type="password"
              required
              autoFocus
              autoComplete="current-password"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="Enter passcode..."
            />
            {error && <div className="field-error">{error}</div>}
          </div>

          <div className="modal-footer">
            <div className="modal-footer-right">
              <button
                type="button"
                className="btn btn-secondary"
                onClick={onClose}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="btn btn-primary"
                disabled={submitting || !code.trim()}
              >
                {submitting ? "Verifying..." : "Unlock Admin"}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};

interface CategoryModalProps {
  open: boolean;
  editingCategory: Category | null;
  onClose: () => void;
  onSave: (name: string, description: string) => void;
  onDelete?: (categoryId: string) => void;
}

export const CategoryModal: React.FC<CategoryModalProps> = ({
  open,
  editingCategory,
  onClose,
  onSave,
  onDelete,
}) => {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");

  useEffect(() => {
    if (open) {
      setName(editingCategory?.name ?? "");
      setDescription(editingCategory?.description ?? "");
    }
  }, [open, editingCategory]);

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    onSave(name.trim(), description.trim());
    onClose();
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h3>{editingCategory ? "Rename Category" : "Add Category"}</h3>
          <button
            type="button"
            className="btn btn-icon"
            onClick={onClose}
            aria-label="Close modal"
          >
            <X size={18} />
          </button>
        </div>

        <form className="modal-form" onSubmit={handleSubmit}>
          <div className="field">
            <label htmlFor="cat-name-input">Category Name</label>
            <input
              id="cat-name-input"
              type="text"
              required
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., Easter Specials"
            />
          </div>

          <div className="field">
            <label htmlFor="cat-desc-input">Short Description (Optional)</label>
            <input
              id="cat-desc-input"
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="e.g., Choir & congregation setlist"
            />
          </div>

          <div className="modal-footer">
            {editingCategory && !editingCategory.pinned && onDelete && (
              <button
                type="button"
                className="btn btn-danger"
                onClick={() => {
                  if (
                    window.confirm(
                      `Delete category "${editingCategory.name}"? Songs inside will be moved to the primary setlist.`
                    )
                  ) {
                    onDelete(editingCategory.id);
                    onClose();
                  }
                }}
              >
                Delete Category
              </button>
            )}
            <div className="modal-footer-right">
              <button
                type="button"
                className="btn btn-secondary"
                onClick={onClose}
              >
                Cancel
              </button>
              <button type="submit" className="btn btn-primary">
                Save
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};

interface BulkImportModalProps {
  open: boolean;
  categories: Category[];
  defaultCategoryId: string;
  onClose: () => void;
  onImport: (
    categoryId: string,
    items: Array<{ title: string; artist: string }>
  ) => void;
}

export const BulkImportModal: React.FC<BulkImportModalProps> = ({
  open,
  categories,
  defaultCategoryId,
  onClose,
  onImport,
}) => {
  const [categoryId, setCategoryId] = useState(defaultCategoryId);
  const [rawText, setRawText] = useState("");

  useEffect(() => {
    if (open) {
      setCategoryId(defaultCategoryId || categories[0]?.id || "christmas-songs");
      setRawText("");
    }
  }, [open, defaultCategoryId, categories]);

  if (!open) return null;

  const parsed = parseBulkSongList(rawText);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (parsed.length === 0) return;
    onImport(categoryId, parsed);
    onClose();
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h3>Bulk Import Numbered List</h3>
          <button
            type="button"
            className="btn btn-icon"
            onClick={onClose}
            aria-label="Close modal"
          >
            <X size={18} />
          </button>
        </div>

        <form className="modal-form" onSubmit={handleSubmit}>
          <div className="field">
            <label htmlFor="bulk-category">Target Category</label>
            <select
              id="bulk-category"
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
            >
              {categories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.name}
                </option>
              ))}
            </select>
          </div>

          <div className="field">
            <label htmlFor="bulk-textarea">
              Paste Numbered or Plain List (One Song Per Line)
            </label>
            <textarea
              id="bulk-textarea"
              autoFocus
              value={rawText}
              onChange={(e) => setRawText(e.target.value)}
              placeholder={`1. भजन 102 — येशू मेरो राजा\n2. Christmas Bada Din (Adrian Dewan)\n3. Silent Night`}
            />
          </div>

          <div className="section-label">
            Detected: {parsed.length} song{parsed.length === 1 ? "" : "s"}
          </div>

          <div className="modal-footer">
            <div className="modal-footer-right">
              <button
                type="button"
                className="btn btn-secondary"
                onClick={onClose}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="btn btn-primary"
                disabled={parsed.length === 0}
              >
                Import {parsed.length > 0 ? `(${parsed.length})` : ""}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};

interface SongModalProps {
  open: boolean;
  categories: Category[];
  defaultCategoryId: string;
  nextSuggestedSn: number;
  editingSong: Song | null;
  onClose: () => void;
  onSave: (
    data: {
      id?: string;
      sn: number;
      categoryId: string;
      number?: string;
      title: string;
      artist: string;
      key: string;
      capo: string;
      beat: string;
      tempo: string;
      lyrics: string;
      chordNotes: string;
    },
    openChordEditorAfter?: boolean
  ) => void;
  onDelete?: (songId: string) => void;
}

export const SongModal: React.FC<SongModalProps> = ({
  open,
  categories,
  defaultCategoryId,
  nextSuggestedSn,
  editingSong,
  onClose,
  onSave,
  onDelete,
}) => {
  const [sn, setSn] = useState(String(nextSuggestedSn));
  const [title, setTitle] = useState("");
  const [bhajanNumber, setBhajanNumber] = useState("");
  const [artist, setArtist] = useState("");
  const [categoryId, setCategoryId] = useState(defaultCategoryId);
  const [key, setKey] = useState("G");
  const [beat, setBeat] = useState("");
  const [capo, setCapo] = useState("None");
  const [tempo, setTempo] = useState("");
  const [lyrics, setLyrics] = useState("");
  const [chordNotes, setChordNotes] = useState("");

  useEffect(() => {
    if (open) {
      setSn(String(editingSong?.sn ?? nextSuggestedSn));
      setTitle(editingSong?.title ?? "");
      setBhajanNumber(editingSong?.number ?? "");
      setArtist(editingSong?.artist ?? "");
      setCategoryId(editingSong?.categoryId ?? defaultCategoryId);
      setKey(editingSong?.key ?? "G");
      setBeat(editingSong?.beat ?? "");
      setCapo(editingSong?.capo ?? "None");
      setTempo(editingSong?.tempo ?? "");
      setLyrics(
        editingSong?.pendingLyrics
          ? ""
          : editingSong?.lyrics ?? "[Chorus]\n"
      );
      setChordNotes(editingSong?.chordNotes ?? "");
    }
  }, [open, editingSong, defaultCategoryId, nextSuggestedSn]);

  if (!open) return null;

  const submitSong = (openChordEditorAfter: boolean) => {
    if (!title.trim()) return;
    const parsedSn = Number.parseInt(sn, 10);
    onSave(
      {
        id: editingSong?.id,
        sn:
          Number.isFinite(parsedSn) && parsedSn > 0
            ? parsedSn
            : nextSuggestedSn,
        categoryId,
        number: bhajanNumber.trim() || undefined,
        title: title.trim(),
        artist: artist.trim(),
        key: key.trim(),
        beat: beat.trim(),
        capo: capo.trim() || "None",
        tempo: tempo.trim(),
        lyrics: lyrics.trim() || `[Verse 1]\n${title.trim()}`,
        chordNotes: chordNotes.trim(),
      },
      openChordEditorAfter
    );
    onClose();
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h3>{editingSong ? "Edit Song" : "Add New Song"}</h3>
          <button
            type="button"
            className="btn btn-icon"
            onClick={onClose}
            aria-label="Close modal"
          >
            <X size={18} />
          </button>
        </div>

        <form
          className="modal-form"
          onSubmit={(e) => {
            e.preventDefault();
            submitSong(false);
          }}
        >
          <div className="form-grid-sn">
            <div className="field">
              <label htmlFor="song-sn">SN #</label>
              <input
                id="song-sn"
                type="number"
                min={1}
                required
                value={sn}
                onChange={(e) => setSn(e.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="song-title">Title (Devanagari or English)</label>
              <input
                id="song-title"
                type="text"
                required
                autoFocus
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., भजन 40 — Arddha Nishama"
              />
            </div>
          </div>

          <div className="form-grid-3">
            <div className="field">
              <label htmlFor="song-cat">Category</label>
              <select
                id="song-cat"
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
              >
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="song-artist">Artist / Composer</label>
              <input
                id="song-artist"
                type="text"
                value={artist}
                onChange={(e) => setArtist(e.target.value)}
                placeholder="e.g., Adrian Dewan"
              />
            </div>
            <div className="field">
              <label htmlFor="song-bhajan-num">Bhajan # (Optional)</label>
              <input
                id="song-bhajan-num"
                type="text"
                value={bhajanNumber}
                onChange={(e) => setBhajanNumber(e.target.value)}
                placeholder="e.g., 40"
              />
            </div>
          </div>

          <div className="form-grid-4">
            <div className="field">
              <label htmlFor="song-key">Key / Scale</label>
              <input
                id="song-key"
                type="text"
                value={key}
                onChange={(e) => setKey(e.target.value)}
                placeholder="G"
              />
            </div>
            <div className="field">
              <label htmlFor="song-beat">Beat</label>
              <input
                id="song-beat"
                type="text"
                value={beat}
                onChange={(e) => setBeat(e.target.value)}
                placeholder="6/8 or 4/4"
              />
            </div>
            <div className="field">
              <label htmlFor="song-capo">Capo</label>
              <input
                id="song-capo"
                type="text"
                value={capo}
                onChange={(e) => setCapo(e.target.value)}
                placeholder="None"
              />
            </div>
            <div className="field">
              <label htmlFor="song-tempo">Tempo</label>
              <input
                id="song-tempo"
                type="text"
                value={tempo}
                onChange={(e) => setTempo(e.target.value)}
                placeholder="90 BPM"
              />
            </div>
          </div>

          <div className="field">
            <label htmlFor="song-lyrics">
              Lyrics (supports chords above lines or [G]inline chords)
            </label>
            <textarea
              id="song-lyrics"
              value={lyrics}
              onChange={(e) => setLyrics(e.target.value)}
              placeholder={`[Chorus]\n[D]अर्द्ध निशामा [G]लिई सुसन्देश\n\nOr paste chords on the line above lyrics, or save and tap words to place chords!`}
            />
          </div>

          <div className="field">
            <label htmlFor="song-notes">Rehearsal / Chord Notes</label>
            <textarea
              id="song-notes"
              style={{ minHeight: 72 }}
              value={chordNotes}
              onChange={(e) => setChordNotes(e.target.value)}
              placeholder="Intro: G - D - Em - C..."
            />
          </div>

          <div className="modal-footer">
            {editingSong && onDelete && (
              <button
                type="button"
                className="btn btn-danger"
                onClick={() => {
                  if (window.confirm(`Delete "${editingSong.title}"?`)) {
                    onDelete(editingSong.id);
                    onClose();
                  }
                }}
              >
                Delete
              </button>
            )}
            <div className="modal-footer-right">
              <button
                type="button"
                className="btn btn-secondary"
                onClick={onClose}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-blue"
                onClick={() => submitSong(true)}
                disabled={!title.trim()}
              >
                Save &amp; Add Chords
              </button>
              <button
                type="submit"
                className="btn btn-primary"
                disabled={!title.trim()}
              >
                Save Song
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
