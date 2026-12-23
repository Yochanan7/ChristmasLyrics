import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Category, Song, SongbookState } from "./types";
import { exportSongbookJson, normalizeSongbookState } from "./utils/storage";
import { parseChordsAndLyrics } from "./utils/chordParser";
import { transposeChordsMap } from "./utils/chords";
import { useSongbookState } from "./hooks/useSongbookState";
import { GlobalToolbar } from "./components/GlobalToolbar";
import { CategoriesView } from "./components/CategoriesView";
import { CategorySongsView } from "./components/CategorySongsView";
import {
  AdminUnlockModal,
  BulkImportModal,
  CategoryModal,
  SongModal,
} from "./components/Modals";

function readSnFromUrl(): number | null {
  try {
    const params = new URLSearchParams(window.location.search);
    const raw = params.get("sn");
    if (!raw) return null;
    const parsed = Number.parseInt(raw, 10);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
  } catch {
    return null;
  }
}

function updateUrlSn(sn: number | null) {
  try {
    const url = new URL(window.location.href);
    if (sn && sn > 0) {
      url.searchParams.set("sn", String(sn));
    } else {
      url.searchParams.delete("sn");
    }
    window.history.replaceState({}, "", url.toString());
  } catch {}
}

export const App: React.FC = () => {
  const {
    state,
    setState,
    cloudStatus,
    isAdmin,
    unlockAdmin,
    lockAdmin,
    pushAdminMutation,
    displayPrefs,
    setDisplayPrefs,
    transposeMap,
    setTransposeMap,
    capoMap,
    setCapoMap,
  } = useSongbookState();

  const sortedCategories = useMemo(() => {
    return [...state.categories].sort((a, b) => {
      if (a.pinned && !b.pinned) return -1;
      if (!a.pinned && b.pinned) return 1;
      return a.order - b.order;
    });
  }, [state.categories]);

  const sortedSongs = useMemo(
    () => [...state.songs].sort((a, b) => a.sn - b.sn),
    [state.songs]
  );

  const primaryCategoryId =
    sortedCategories.find((c) => c.pinned)?.id ||
    sortedCategories[0]?.id ||
    "christmas-songs";

  const [view, setView] = useState<"setlist" | "categories">("setlist");
  const [activeCategoryId, setActiveCategoryId] = useState<string>(primaryCategoryId);
  const [selectedSongId, setSelectedSongId] = useState<string | null>(() => {
    const urlSn = readSnFromUrl();
    if (urlSn !== null) {
      const matched = state.songs.find((s) => s.sn === urlSn);
      if (matched) return matched.id;
    }
    if (typeof window !== "undefined" && window.innerWidth >= 900) {
      const first = sortedSongs.find((s) => s.categoryId === primaryCategoryId);
      return first?.id ?? sortedSongs[0]?.id ?? null;
    }
    return null;
  });

  const [searchQuery, setSearchQuery] = useState("");
  const [toast, setToast] = useState<string | null>(null);
  const [copiedSetlist, setCopiedSetlist] = useState(false);
  const [editChordsMode, setEditChordsMode] = useState(false);
  const [settingsExpanded, setSettingsExpanded] = useState<boolean>(() =>
    typeof window !== "undefined" ? window.innerWidth >= 768 : true
  );
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [undoStack, setUndoStack] = useState<
    Array<{ lyrics: string; chords: Record<string, string> }>
  >([]);
  const [redoStack, setRedoStack] = useState<
    Array<{ lyrics: string; chords: Record<string, string> }>
  >([]);

  // Modals
  const [adminUnlockOpen, setAdminUnlockOpen] = useState(false);
  const [pendingUnlockAction, setPendingUnlockAction] = useState<
    "addSong" | null
  >(null);
  const [categoryModalOpen, setCategoryModalOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState<Category | null>(null);
  const [bulkModalOpen, setBulkModalOpen] = useState(false);
  const [songModalOpen, setSongModalOpen] = useState(false);
  const [editingSong, setEditingSong] = useState<Song | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 2400);
  }, []);

  // Keep selected song aligned if URL ?sn= arrives after cloud sync
  useEffect(() => {
    const urlSn = readSnFromUrl();
    if (urlSn !== null) {
      const matched = state.songs.find((s) => s.sn === urlSn);
      if (matched) {
        setActiveCategoryId(matched.categoryId);
        setSelectedSongId(matched.id);
        setView("setlist");
      }
    }
  }, [state.songs]);

  useEffect(() => {
    if (!isAdmin) {
      setEditChordsMode(false);
    }
  }, [isAdmin]);

  const enterFullscreen = useCallback(() => {
    setEditChordsMode(false);
    setIsFullscreen(true);
    try {
      if (
        document.documentElement.requestFullscreen &&
        !document.fullscreenElement
      ) {
        document.documentElement.requestFullscreen().catch(() => {});
      }
    } catch {}
  }, []);

  const exitFullscreen = useCallback(() => {
    setIsFullscreen(false);
    try {
      if (document.fullscreenElement && document.exitFullscreen) {
        document.exitFullscreen().catch(() => {});
      }
    } catch {}
  }, []);

  useEffect(() => {
    const onFullscreenChange = () => {
      if (!document.fullscreenElement) {
        setIsFullscreen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && isFullscreen) {
        exitFullscreen();
      }
    };
    document.addEventListener("fullscreenchange", onFullscreenChange);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("fullscreenchange", onFullscreenChange);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [isFullscreen, exitFullscreen]);

  const activeCategory = useMemo(
    () =>
      state.categories.find((c) => c.id === activeCategoryId) ||
      sortedCategories[0] ||
      null,
    [state.categories, activeCategoryId, sortedCategories]
  );

  const activeCategorySongs = useMemo(() => {
    if (!activeCategory) return sortedSongs;
    return sortedSongs.filter((s) => s.categoryId === activeCategory.id);
  }, [sortedSongs, activeCategory]);

  const nextSuggestedSn = useMemo(() => {
    const maxSn = state.songs.reduce((max, s) => Math.max(max, s.sn || 0), 0);
    return maxSn + 1;
  }, [state.songs]);

  const handleSelectSong = useCallback(
    (songId: string | null) => {
      setSelectedSongId(songId);
      setEditChordsMode(false);
      setUndoStack([]);
      setRedoStack([]);
      if (songId && typeof window !== "undefined" && window.innerWidth < 768) {
        setSettingsExpanded(false);
      }
      if (!songId) {
        updateUrlSn(null);
        return;
      }
      const found = state.songs.find((s) => s.id === songId);
      if (found) {
        updateUrlSn(found.sn);
      }
    },
    [state.songs]
  );

  const handleJumpToSn = useCallback(
    (sn: number) => {
      const target = state.songs.find((s) => s.sn === sn);
      if (!target) {
        showToast(`No song found with SN #${sn}`);
        return;
      }
      setActiveCategoryId(target.categoryId);
      setSelectedSongId(target.id);
      setView("setlist");
      setEditChordsMode(false);
      updateUrlSn(target.sn);
      showToast(`Opened SN #${target.sn}: ${target.shortLabel || target.title}`);
    },
    [state.songs, showToast]
  );

  const handleRequestAddSong = () => {
    if (!isAdmin) {
      setPendingUnlockAction("addSong");
      setAdminUnlockOpen(true);
      return;
    }
    setEditingSong(null);
    setSongModalOpen(true);
  };

  // =========================================================
  // CATEGORY ACTIONS (Admin-only)
  // =========================================================

  const handleSaveCategory = async (name: string, description: string) => {
    if (!isAdmin) return;
    let savedCat: Category;
    if (editingCategory) {
      savedCat = { ...editingCategory, name, description };
      setState((prev) => ({
        ...prev,
        categories: prev.categories.map((c) =>
          c.id === editingCategory.id ? savedCat : c
        ),
      }));
    } else {
      const maxOrder = state.categories.reduce(
        (max, c) => Math.max(max, c.order),
        0
      );
      savedCat = {
        id: `cat-${Date.now()}`,
        name,
        description,
        order: maxOrder + 1,
      };
      setState((prev) => ({
        ...prev,
        categories: [...prev.categories, savedCat],
      }));
    }
    const res = await pushAdminMutation({
      type: "saveCategory",
      category: savedCat,
    });
    if (res.error) showToast(res.error);
    else showToast(editingCategory ? `Renamed to "${name}"` : `Added "${name}"`);
  };

  const handleDeleteCategory = async (categoryId: string) => {
    if (!isAdmin) return;
    const target = state.categories.find((c) => c.id === categoryId);
    if (!target || target.pinned) return;
    const fallbackId =
      state.categories.find((c) => c.pinned)?.id ||
      state.categories.find((c) => c.id !== categoryId)?.id ||
      "christmas-songs";

    setState((prev) => ({
      ...prev,
      categories: prev.categories.filter((c) => c.id !== categoryId),
      songs: prev.songs.map((s) =>
        s.categoryId === categoryId ? { ...s, categoryId: fallbackId } : s
      ),
    }));
    if (activeCategoryId === categoryId) {
      setActiveCategoryId(fallbackId);
      setSelectedSongId(null);
    }

    const res = await pushAdminMutation({
      type: "deleteCategory",
      categoryId,
      fallbackCategoryId: fallbackId,
    });
    showToast(res.error || "Category deleted");
  };

  const handleReorderCategory = async (
    categoryId: string,
    direction: -1 | 1
  ) => {
    if (!isAdmin) return;
    const pinned = state.categories.filter((c) => c.pinned);
    const others = state.categories
      .filter((c) => !c.pinned)
      .sort((a, b) => a.order - b.order);

    const idx = others.findIndex((c) => c.id === categoryId);
    const swapIdx = idx + direction;
    if (idx === -1 || swapIdx < 0 || swapIdx >= others.length) return;

    const next = [...others];
    const [moved] = next.splice(idx, 1);
    next.splice(swapIdx, 0, moved);
    const reindexed = next.map((c, i) => ({ ...c, order: i + 1 }));
    const updated = [...pinned, ...reindexed];

    setState((prev) => ({ ...prev, categories: updated }));
    await pushAdminMutation({ type: "reorderCategories", categories: updated });
  };

  const handleDragReorder = async (sourceId: string, targetId: string) => {
    if (!isAdmin) return;
    const pinned = state.categories.filter((c) => c.pinned);
    const others = state.categories
      .filter((c) => !c.pinned)
      .sort((a, b) => a.order - b.order);

    const fromIdx = others.findIndex((c) => c.id === sourceId);
    const toIdx = others.findIndex((c) => c.id === targetId);
    if (fromIdx === -1 || toIdx === -1) return;

    const next = [...others];
    const [moved] = next.splice(fromIdx, 1);
    next.splice(toIdx, 0, moved);
    const reindexed = next.map((c, i) => ({ ...c, order: i + 1 }));
    const updated = [...pinned, ...reindexed];

    setState((prev) => ({ ...prev, categories: updated }));
    await pushAdminMutation({ type: "reorderCategories", categories: updated });
  };

  // =========================================================
  // SONG ACTIONS (Admin-only writes + Member temporary transpose)
  // =========================================================

  const handleBulkImport = async (
    categoryId: string,
    items: Array<{ title: string; artist: string }>
  ) => {
    if (!isAdmin) return;
    const baseTime = Date.now();
    let snCounter = nextSuggestedSn;
    const newSongs: Song[] = items.map((item, i) => ({
      id: `song-${baseTime}-${i}`,
      sn: snCounter++,
      categoryId,
      title: item.title,
      artist: item.artist,
      key: "G",
      capo: "None",
      tempo: "",
      beat: "",
      lyrics: `[Verse 1]\n${item.title}`,
      chordNotes: "",
      chords: {},
      createdAt: baseTime + i,
      updatedAt: baseTime + i,
    }));

    setState((prev) => ({
      ...prev,
      songs: [...prev.songs, ...newSongs],
    }));

    const res = await pushAdminMutation({ type: "bulkImport", songs: newSongs });
    showToast(
      res.error ||
        `Imported ${newSongs.length} song${newSongs.length === 1 ? "" : "s"}`
    );
  };

  const resolveUniqueSn = (requestedSn: number, excludeId?: string): number => {
    const used = new Set(
      state.songs.filter((s) => s.id !== excludeId).map((s) => s.sn)
    );
    if (!used.has(requestedSn)) return requestedSn;
    let candidate = Math.max(1, requestedSn);
    while (used.has(candidate)) candidate++;
    return candidate;
  };

  const handleSaveSong = async (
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
    openChordEditorAfter = false
  ) => {
    if (!isAdmin) return;
    const parsed = parseChordsAndLyrics(data.lyrics);
    const hasParsedChords = Object.keys(parsed.chords).length > 0;
    const assignedSn = resolveUniqueSn(data.sn, data.id);
    const now = Date.now();

    let savedSong: Song;
    if (data.id) {
      const existing = state.songs.find((s) => s.id === data.id);
      savedSong = {
        ...(existing as Song),
        sn: assignedSn,
        categoryId: data.categoryId,
        number: data.number,
        type: data.number ? "Bhajan" : existing?.type || "Song",
        title: data.title,
        artist: data.artist,
        key: data.key,
        capo: data.capo,
        beat: data.beat,
        tempo: data.tempo,
        lyrics: hasParsedChords ? parsed.lyrics : data.lyrics,
        chords: hasParsedChords ? parsed.chords : existing?.chords || {},
        chordNotes: data.chordNotes,
        pendingLyrics: false,
        updatedAt: now,
      };
      setState((prev) => ({
        ...prev,
        songs: prev.songs.map((s) => (s.id === data.id ? savedSong : s)),
      }));
    } else {
      savedSong = {
        id: `song-${now}`,
        sn: assignedSn,
        categoryId: data.categoryId,
        number: data.number,
        type: data.number ? "Bhajan" : "Song",
        title: data.title,
        artist: data.artist,
        key: data.key,
        capo: data.capo,
        beat: data.beat,
        tempo: data.tempo,
        language: "Nepali",
        lyrics: hasParsedChords ? parsed.lyrics : data.lyrics,
        chordNotes: data.chordNotes,
        chords: hasParsedChords ? parsed.chords : {},
        pendingLyrics: false,
        createdAt: now,
        updatedAt: now,
      };
      setState((prev) => ({
        ...prev,
        songs: [...prev.songs, savedSong],
      }));
    }

    setActiveCategoryId(savedSong.categoryId);
    setSelectedSongId(savedSong.id);
    setView("setlist");
    updateUrlSn(savedSong.sn);
    if (openChordEditorAfter) {
      setDisplayPrefs((prev) => ({ ...prev, showChords: true }));
      setEditChordsMode(true);
    }

    const res = await pushAdminMutation({ type: "saveSong", song: savedSong });
    if (res.error) {
      showToast(res.error);
    } else if (openChordEditorAfter) {
      showToast(`Saved SN #${savedSong.sn} — tap any word to add chords`);
    } else {
      showToast(
        data.id
          ? `Updated SN #${savedSong.sn}`
          : `Added SN #${savedSong.sn}: "${savedSong.title}"`
      );
    }
  };

  const handleDeleteSong = async (songId: string) => {
    if (!isAdmin) return;
    setState((prev) => ({
      ...prev,
      songs: prev.songs.filter((s) => s.id !== songId),
    }));
    if (selectedSongId === songId) {
      setSelectedSongId(null);
      updateUrlSn(null);
    }
    const res = await pushAdminMutation({ type: "deleteSong", songId });
    showToast(res.error || "Song deleted");
  };

  const handleUpdateSongField = async (songId: string, patch: Partial<Song>) => {
    if (!isAdmin) return;
    const existing = state.songs.find((s) => s.id === songId);
    if (!existing) return;
    const updated: Song = { ...existing, ...patch, updatedAt: Date.now() };
    setState((prev) => ({
      ...prev,
      songs: prev.songs.map((s) => (s.id === songId ? updated : s)),
    }));
    const res = await pushAdminMutation({ type: "saveSong", song: updated });
    if (res.error) showToast(res.error);
  };

  const pushUndoSnapshot = (existing: Song) => {
    setUndoStack((prev) => [
      ...prev.slice(-29),
      { lyrics: existing.lyrics, chords: { ...existing.chords } },
    ]);
    setRedoStack([]);
  };

  const applySongChordsChange = async (
    songId: string,
    nextLyrics: string,
    nextChords: Record<string, string>,
    recordUndo = true
  ) => {
    if (!isAdmin) return;
    const existing = state.songs.find((s) => s.id === songId);
    if (!existing) return;
    if (recordUndo) {
      pushUndoSnapshot(existing);
    }
    const updated: Song = {
      ...existing,
      lyrics: nextLyrics,
      chords: nextChords,
      updatedAt: Date.now(),
    };
    setState((prev) => ({
      ...prev,
      songs: prev.songs.map((s) => (s.id === songId ? updated : s)),
    }));
    const res = await pushAdminMutation({ type: "saveSong", song: updated });
    if (res.error) showToast(res.error);
  };

  const handleUpdateChord = async (
    songId: string,
    slotKey: string,
    chord: string
  ) => {
    const existing = state.songs.find((s) => s.id === songId);
    if (!existing) return;
    const nextChords = { ...existing.chords };
    if (chord) {
      nextChords[slotKey] = chord;
    } else {
      delete nextChords[slotKey];
    }
    await applySongChordsChange(songId, existing.lyrics, nextChords);
  };

  const handleMoveChord = async (
    songId: string,
    fromSlotKey: string,
    toSlotKey: string,
    chord: string
  ) => {
    const existing = state.songs.find((s) => s.id === songId);
    if (!existing) return;
    const nextChords = { ...existing.chords };
    delete nextChords[fromSlotKey];
    if (chord) {
      nextChords[toSlotKey] = chord;
    }
    await applySongChordsChange(songId, existing.lyrics, nextChords);
  };

  const handleReplaceChords = async (
    songId: string,
    nextChords: Record<string, string>
  ) => {
    const existing = state.songs.find((s) => s.id === songId);
    if (!existing) return;
    await applySongChordsChange(songId, existing.lyrics, nextChords);
  };

  const handleApplyBracketEdit = async (
    songId: string,
    nextLyrics: string,
    nextChords: Record<string, string>
  ) => {
    await applySongChordsChange(songId, nextLyrics, nextChords);
    showToast("Bracket chord changes applied");
  };

  const handleUndo = async () => {
    if (!effectiveSongId || undoStack.length === 0) return;
    const existing = state.songs.find((s) => s.id === effectiveSongId);
    if (!existing) return;
    const previous = undoStack[undoStack.length - 1];
    setUndoStack((prev) => prev.slice(0, -1));
    setRedoStack((prev) => [
      ...prev.slice(-29),
      { lyrics: existing.lyrics, chords: { ...existing.chords } },
    ]);
    await applySongChordsChange(
      effectiveSongId,
      previous.lyrics,
      previous.chords,
      false
    );
  };

  const handleRedo = async () => {
    if (!effectiveSongId || redoStack.length === 0) return;
    const existing = state.songs.find((s) => s.id === effectiveSongId);
    if (!existing) return;
    const next = redoStack[redoStack.length - 1];
    setRedoStack((prev) => prev.slice(0, -1));
    setUndoStack((prev) => [
      ...prev.slice(-29),
      { lyrics: existing.lyrics, chords: { ...existing.chords } },
    ]);
    await applySongChordsChange(
      effectiveSongId,
      next.lyrics,
      next.chords,
      false
    );
  };

  const handleTransposeTemp = (songId: string, delta: number) => {
    setTransposeMap((prev) => {
      const next = ((prev[songId] || 0) + delta) % 12;
      if (next === 0) {
        const copy = { ...prev };
        delete copy[songId];
        return copy;
      }
      return { ...prev, [songId]: next };
    });
  };

  const handleSetTransposeTemp = (songId: string, steps: number) => {
    setTransposeMap((prev) => {
      const norm = steps % 12;
      if (norm === 0) {
        const copy = { ...prev };
        delete copy[songId];
        return copy;
      }
      return { ...prev, [songId]: norm };
    });
  };

  const handleSetCapoFret = (songId: string, fret: number) => {
    setCapoMap((prev) => {
      if (fret <= 0) {
        if (!(songId in prev)) return prev;
        const copy = { ...prev };
        delete copy[songId];
        return copy;
      }
      return { ...prev, [songId]: Math.min(9, fret) };
    });
  };

  const handleResetTransposeTemp = (songId: string) => {
    setTransposeMap((prev) => {
      if (!(songId in prev)) return prev;
      const copy = { ...prev };
      delete copy[songId];
      return copy;
    });
    setCapoMap((prev) => {
      if (!(songId in prev)) return prev;
      const copy = { ...prev };
      delete copy[songId];
      return copy;
    });
  };

  const handleCommitTransposeAdmin = async (
    songId: string,
    semitones: number
  ) => {
    if (!isAdmin || semitones % 12 === 0) return;
    const existing = state.songs.find((s) => s.id === songId);
    if (!existing) return;

    const { key: newKey, chords: newChords } = transposeChordsMap(
      existing.chords,
      semitones,
      existing.key,
      displayPrefs.accidentalPref || "auto"
    );
    const updated: Song = {
      ...existing,
      key: newKey,
      chords: newChords,
      updatedAt: Date.now(),
    };
    setState((prev) => ({
      ...prev,
      songs: prev.songs.map((s) => (s.id === songId ? updated : s)),
    }));
    handleResetTransposeTemp(songId);
    const res = await pushAdminMutation({ type: "saveSong", song: updated });
    showToast(res.error || `Saved permanent key: ${newKey || "Updated"}`);
  };

  const handleMoveSong = async (songId: string, newCategoryId: string) => {
    if (!isAdmin) return;
    const existing = state.songs.find((s) => s.id === songId);
    if (!existing) return;
    const destName =
      state.categories.find((c) => c.id === newCategoryId)?.name || "category";
    const updated: Song = {
      ...existing,
      categoryId: newCategoryId,
      updatedAt: Date.now(),
    };
    setState((prev) => ({
      ...prev,
      songs: prev.songs.map((s) => (s.id === songId ? updated : s)),
    }));
    const res = await pushAdminMutation({ type: "saveSong", song: updated });
    showToast(res.error || `Moved to ${destName}`);
  };

  const handleCopySetlist = async () => {
    if (!activeCategory || activeCategorySongs.length === 0) return;
    const header = `${activeCategory.name} (${activeCategorySongs.length} songs)`;
    const lines = activeCategorySongs.map((s) => {
      const details = [
        s.artist ? `(${s.artist})` : "",
        s.key ? `Key: ${s.key}` : "",
        s.beat ? `Beat: ${s.beat}` : "",
      ]
        .filter(Boolean)
        .join(" • ");
      return `SN ${s.sn}. ${s.title}${details ? ` — ${details}` : ""}`;
    });
    const text = `${header}\n${lines.join("\n")}`;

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
    setCopiedSetlist(true);
    showToast("Setlist copied to clipboard");
    window.setTimeout(() => setCopiedSetlist(false), 2000);
  };

  const handleImportBackup = (file: File) => {
    if (!isAdmin) return;
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as SongbookState;
        if (!Array.isArray(parsed.categories) || !Array.isArray(parsed.songs)) {
          throw new Error("Invalid backup");
        }
        const normalized = normalizeSongbookState(parsed);
        setState(normalized);
        setSelectedSongId(null);
        updateUrlSn(null);
        const res = await pushAdminMutation({
          type: "importBackup",
          categories: normalized.categories,
          songs: normalized.songs,
        });
        showToast(res.error || "Backup restored");
      } catch {
        window.alert("Invalid JSON backup file.");
      }
    };
    reader.readAsText(file);
  };

  const effectiveSongId =
    selectedSongId || activeCategorySongs[0]?.id || null;

  return (
    <div
      className={`app-shell ${isFullscreen ? "is-fullscreen" : ""} ${
        isAdmin && editChordsMode ? "has-chord-dock" : ""
      }`}
    >
      {!isFullscreen && (
        <GlobalToolbar
          view={view}
          hasSelectedSongMobile={Boolean(selectedSongId)}
          canFullscreen={view === "setlist" && Boolean(effectiveSongId)}
          settingsExpanded={settingsExpanded}
          onToggleSettingsExpanded={() => setSettingsExpanded((v) => !v)}
          onEnterFullscreen={enterFullscreen}
          onBackToSetlistList={() => handleSelectSong(null)}
          onNavigateView={(nextView) => setView(nextView)}
          onJumpToSn={handleJumpToSn}
          displayPrefs={displayPrefs}
          onUpdateDisplayPrefs={(patch) =>
            setDisplayPrefs((prev) => ({ ...prev, ...patch }))
          }
          isAdmin={isAdmin}
          cloudStatus={cloudStatus}
          onRequestAddSong={handleRequestAddSong}
          onOpenAdminUnlock={() => {
            setPendingUnlockAction(null);
            setAdminUnlockOpen(true);
          }}
          onLockAdmin={() => {
            lockAdmin();
            setEditChordsMode(false);
            showToast("Admin mode locked");
          }}
        />
      )}

      {view === "categories" ? (
        <CategoriesView
          categories={sortedCategories}
          songs={sortedSongs}
          searchQuery={searchQuery}
          isAdmin={isAdmin}
          onSearchChange={setSearchQuery}
          onSelectCategory={(catId) => {
            setActiveCategoryId(catId);
            setView("setlist");
            const firstSong = sortedSongs.find((s) => s.categoryId === catId);
            const nextId =
              window.innerWidth >= 900 ? firstSong?.id ?? null : null;
            handleSelectSong(nextId);
          }}
          onSelectSongDirect={(catId, songId) => {
            setActiveCategoryId(catId);
            setView("setlist");
            handleSelectSong(songId);
          }}
          onAddCategory={() => {
            setEditingCategory(null);
            setCategoryModalOpen(true);
          }}
          onRenameCategory={(cat) => {
            setEditingCategory(cat);
            setCategoryModalOpen(true);
          }}
          onReorderCategory={handleReorderCategory}
          onDragReorder={handleDragReorder}
          onOpenBulkImport={() => setBulkModalOpen(true)}
          onExportBackup={() => {
            exportSongbookJson(state);
            showToast("Backup exported");
          }}
          onImportBackup={handleImportBackup}
        />
      ) : activeCategory ? (
        <CategorySongsView
          category={activeCategory}
          allCategories={sortedCategories}
          songs={activeCategorySongs}
          selectedSongId={selectedSongId}
          isAdmin={isAdmin}
          isFullscreen={isFullscreen}
          onEnterFullscreen={enterFullscreen}
          onExitFullscreen={exitFullscreen}
          displayPrefs={displayPrefs}
          transposeSteps={
            effectiveSongId ? transposeMap[effectiveSongId] || 0 : 0
          }
          capoFret={effectiveSongId ? capoMap[effectiveSongId] || 0 : 0}
          editChordsMode={editChordsMode}
          canUndo={undoStack.length > 0}
          canRedo={redoStack.length > 0}
          onUndo={handleUndo}
          onRedo={handleRedo}
          onToggleEditChords={() => {
            if (!displayPrefs.showChords) {
              setDisplayPrefs((prev) => ({ ...prev, showChords: true }));
            }
            setEditChordsMode((v) => !v);
          }}
          onUpdateDisplayPrefs={(patch) =>
            setDisplayPrefs((prev) => ({ ...prev, ...patch }))
          }
          onSelectSong={handleSelectSong}
          onCopySetlist={handleCopySetlist}
          copiedSetlist={copiedSetlist}
          onAddSong={handleRequestAddSong}
          onBulkImport={() => setBulkModalOpen(true)}
          onEditSong={(song) => {
            setEditingSong(song);
            setSongModalOpen(true);
          }}
          onUpdateSongField={handleUpdateSongField}
          onUpdateChord={handleUpdateChord}
          onMoveChord={handleMoveChord}
          onReplaceChords={handleReplaceChords}
          onApplyBracketEdit={handleApplyBracketEdit}
          onTransposeTemp={handleTransposeTemp}
          onSetTransposeTemp={handleSetTransposeTemp}
          onSetCapoFret={handleSetCapoFret}
          onResetTransposeTemp={handleResetTransposeTemp}
          onCommitTransposeAdmin={handleCommitTransposeAdmin}
          onMoveSong={handleMoveSong}
          onNotify={showToast}
          onEditCategory={() => {
            setEditingCategory(activeCategory);
            setCategoryModalOpen(true);
          }}
        />
      ) : null}

      <AdminUnlockModal
        open={adminUnlockOpen}
        onClose={() => {
          setAdminUnlockOpen(false);
          setPendingUnlockAction(null);
        }}
        onUnlock={unlockAdmin}
        onSuccess={() => {
          showToast("Admin mode unlocked");
          if (pendingUnlockAction === "addSong") {
            setEditingSong(null);
            setSongModalOpen(true);
          }
          setPendingUnlockAction(null);
        }}
      />

      <CategoryModal
        open={categoryModalOpen}
        editingCategory={editingCategory}
        onClose={() => setCategoryModalOpen(false)}
        onSave={handleSaveCategory}
        onDelete={handleDeleteCategory}
      />

      <BulkImportModal
        open={bulkModalOpen}
        categories={sortedCategories}
        defaultCategoryId={activeCategoryId || primaryCategoryId}
        onClose={() => setBulkModalOpen(false)}
        onImport={handleBulkImport}
      />

      <SongModal
        open={songModalOpen}
        categories={sortedCategories}
        defaultCategoryId={activeCategoryId || primaryCategoryId}
        nextSuggestedSn={nextSuggestedSn}
        editingSong={editingSong}
        onClose={() => setSongModalOpen(false)}
        onSave={handleSaveSong}
        onDelete={handleDeleteSong}
      />

      {toast && (
        <div className="toast" role="status" aria-live="polite">
          {toast}
        </div>
      )}
    </div>
  );
};

export default App;
