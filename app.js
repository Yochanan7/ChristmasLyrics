(function () {
  "use strict";

  const STORAGE_KEY = "anugraha_choir_christmas_songs_v1";
  const PREFS_KEY = "anugraha_choir_prefs_v1";

  // State
  let songs = loadSongs();
  let prefs = loadPrefs();
  let activeSongId = null;
  let editChordsMode = true;
  let activeChordInput = null;
  let modalEditingSongId = null;
  let saveTimer = null;

  // DOM references
  const homeScreen = document.getElementById("home-screen");
  const listScreen = document.getElementById("list-screen");
  const songScreen = document.getElementById("song-screen");

  const openLyricsListBtn = document.getElementById("open-lyrics-list-btn");
  const backToHomeBtn = document.getElementById("back-to-home-btn");
  const backToListBtn = document.getElementById("back-to-list-btn");

  const songGrid = document.getElementById("song-grid");
  const songSearchInput = document.getElementById("song-search-input");
  const emptySearchMsg = document.getElementById("empty-search-msg");

  const activeSongTitle = document.getElementById("active-song-title");
  const songKeyInput = document.getElementById("song-key-input");
  const saveStatus = document.getElementById("save-status");
  const toggleEditChordsBtn = document.getElementById("toggle-edit-chords-btn");
  const editHelperBar = document.getElementById("edit-helper-bar");
  const lyricsSheet = document.getElementById("lyrics-sheet");

  const transposeDownBtn = document.getElementById("transpose-down-btn");
  const transposeUpBtn = document.getElementById("transpose-up-btn");
  const fontDownBtn = document.getElementById("font-down-btn");
  const fontUpBtn = document.getElementById("font-up-btn");
  const columnsToggleBtn = document.getElementById("columns-toggle-btn");
  const editLyricsBtn = document.getElementById("edit-lyrics-btn");
  const clearActiveChordBtn = document.getElementById("clear-active-chord-btn");

  const addSongBtn = document.getElementById("add-song-btn");
  const exportBtn = document.getElementById("export-btn");
  const importBtn = document.getElementById("import-btn");
  const importFileInput = document.getElementById("import-file-input");

  const themeBtns = [
    document.getElementById("home-theme-btn"),
    document.getElementById("list-theme-btn"),
    document.getElementById("song-theme-btn")
  ];

  // Modal DOM
  const songModal = document.getElementById("song-modal");
  const modalHeading = document.getElementById("modal-heading");
  const closeModalBtn = document.getElementById("close-modal-btn");
  const cancelModalBtn = document.getElementById("cancel-modal-btn");
  const deleteSongBtn = document.getElementById("delete-song-btn");
  const songForm = document.getElementById("song-form");
  const modalTitleInput = document.getElementById("modal-title-input");
  const modalKeyInput = document.getElementById("modal-key-input");
  const modalLyricsInput = document.getElementById("modal-lyrics-input");

  // =========================================================
  // PERSISTENCE
  // =========================================================

  function loadSongs() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed;
        }
      }
    } catch (err) {
      console.warn("Could not read saved songs, using defaults:", err);
    }
    return JSON.parse(JSON.stringify(window.DEFAULT_CHRISTMAS_SONGS || []));
  }

  function saveSongs(showFeedback = true) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(songs));
      if (showFeedback) {
        flashSaved();
      }
    } catch (err) {
      console.error("Failed to save songs:", err);
    }
  }

  function loadPrefs() {
    const defaults = {
      theme: "dark",
      fontSize: 22,
      columns: 2
    };
    try {
      const raw = localStorage.getItem(PREFS_KEY);
      if (raw) {
        return Object.assign({}, defaults, JSON.parse(raw));
      }
    } catch (_) {}
    return defaults;
  }

  function savePrefs() {
    try {
      localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
    } catch (_) {}
  }

  function flashSaved() {
    if (!saveStatus) return;
    saveStatus.textContent = "Saved ✓";
    saveStatus.style.opacity = "1";
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      saveStatus.textContent = "Saved";
    }, 1500);
  }

  // =========================================================
  // THEME & VIEW PREFERENCES
  // =========================================================

  function applyPrefs() {
    document.documentElement.setAttribute("data-theme", prefs.theme);
    const isDark = prefs.theme === "dark";
    themeBtns.forEach((btn, idx) => {
      if (!btn) return;
      if (idx === 0) {
        btn.textContent = isDark ? "☀ Light Mode" : "☾ Dark Mode";
      } else {
        btn.textContent = isDark ? "☀" : "☾";
      }
    });

    const lyricSize = Math.max(15, Math.min(36, prefs.fontSize));
    const chordSize = Math.max(13, Math.round(lyricSize * 0.82));
    document.documentElement.style.setProperty("--lyric-size", `${lyricSize}px`);
    document.documentElement.style.setProperty("--chord-size", `${chordSize}px`);

    lyricsSheet.classList.toggle("cols-2", prefs.columns === 2);
    lyricsSheet.classList.toggle("cols-1", prefs.columns === 1);
    columnsToggleBtn.textContent = prefs.columns === 2 ? "2 Col" : "1 Col";
  }

  function toggleTheme() {
    prefs.theme = prefs.theme === "dark" ? "light" : "dark";
    savePrefs();
    applyPrefs();
  }

  // =========================================================
  // NAVIGATION
  // =========================================================

  function showScreen(screenEl) {
    [homeScreen, listScreen, songScreen].forEach((s) => s.classList.remove("active"));
    screenEl.classList.add("active");
    window.scrollTo({ top: 0, behavior: "instant" });
  }

  function openSongList() {
    renderSongList(songSearchInput.value);
    showScreen(listScreen);
  }

  function openSong(songId) {
    const song = songs.find((s) => s.id === songId);
    if (!song) return;
    activeSongId = songId;
    activeChordInput = null;
    activeSongTitle.textContent = song.title;
    songKeyInput.value = song.key || "";
    updateEditModeUI();
    renderLyricsSheet(song);
    showScreen(songScreen);
  }

  // =========================================================
  // RENDER: CHRISTMAS SONG LIST
  // =========================================================

  function renderSongList(filterText = "") {
    const query = filterText.trim().toLowerCase();
    const filtered = songs.filter((s) => s.title.toLowerCase().includes(query));

    songGrid.innerHTML = "";
    emptySearchMsg.classList.toggle("hidden", filtered.length > 0);

    filtered.forEach((song, index) => {
      const chordCount = Object.keys(song.chords || {}).filter((k) => song.chords[k]).length;

      const card = document.createElement("div");
      card.className = "song-card";
      card.setAttribute("role", "button");
      card.setAttribute("tabindex", "0");

      card.innerHTML = `
        <div class="song-card-info">
          <div class="song-card-num">Song ${index + 1}</div>
          <h3 class="song-card-title"></h3>
          <div class="song-card-meta">
            ${song.key ? `<span class="song-card-key">Key: ${escapeHtml(song.key)}</span>` : ""}
            <span>${chordCount} chord${chordCount === 1 ? "" : "s"}</span>
          </div>
        </div>
        <button class="song-lyrics-btn" type="button">Lyrics</button>
      `;

      card.querySelector(".song-card-title").textContent = song.title;

      card.addEventListener("click", () => openSong(song.id));
      card.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          openSong(song.id);
        }
      });

      songGrid.appendChild(card);
    });
  }

  // =========================================================
  // RENDER: LYRICS & EDITABLE CHORDS SHEET
  // =========================================================

  function getActiveSong() {
    return songs.find((s) => s.id === activeSongId) || null;
  }

  function updateEditModeUI() {
    toggleEditChordsBtn.setAttribute("aria-pressed", String(editChordsMode));
    toggleEditChordsBtn.textContent = editChordsMode ? "✎ Edit Chords: ON" : "✎ Edit Chords: OFF";
    lyricsSheet.classList.toggle("edit-mode", editChordsMode);
    editHelperBar.classList.toggle("hidden", !editChordsMode);
  }

  function renderLyricsSheet(song) {
    lyricsSheet.innerHTML = "";
    if (!song.chords) song.chords = {};

    const lines = song.lyrics.replace(/\r\n/g, "\n").split("\n");

    // Group lines into stanzas separated by blank lines so 2-column layout stays clean
    let currentStanza = null;

    function ensureStanza() {
      if (!currentStanza) {
        currentStanza = document.createElement("div");
        currentStanza.className = "stanza-block";
        lyricsSheet.appendChild(currentStanza);
      }
      return currentStanza;
    }

    lines.forEach((rawLine, lineIdx) => {
      const trimmed = rawLine.trim();

      if (trimmed === "") {
        currentStanza = null;
        return;
      }

      const stanza = ensureStanza();

      // Section heading like [Verse 1] or [Chorus]
      if (/^\[.+\]$/.test(trimmed)) {
        const heading = document.createElement("div");
        heading.className = "section-heading";
        heading.textContent = trimmed.slice(1, -1);
        stanza.appendChild(heading);
        return;
      }

      const lineEl = document.createElement("div");
      lineEl.className = "lyric-line";

      const words = trimmed.split(/\s+/);

      words.forEach((word, wordIdx) => {
        const slotKey = `${lineIdx}:${wordIdx}`;
        lineEl.appendChild(createWordSlot(song, slotKey, word, false));
      });

      // Trailing slot at the end of a line for turnaround/ending chords
      const trailingKey = `${lineIdx}:${words.length}`;
      lineEl.appendChild(createWordSlot(song, trailingKey, "", true));

      stanza.appendChild(lineEl);
    });
  }

  function createWordSlot(song, slotKey, wordText, isTrailing) {
    const slot = document.createElement("span");
    slot.className = isTrailing ? "word-slot trailing-slot" : "word-slot";
    slot.dataset.slotKey = slotKey;

    const chordCell = document.createElement("span");
    chordCell.className = "chord-cell";

    const chordVal = (song.chords && song.chords[slotKey]) || "";
    const chip = createChordChip(slotKey, chordVal);
    chordCell.appendChild(chip);

    const wordEl = document.createElement("span");
    wordEl.className = "lyric-word";
    wordEl.textContent = wordText || "\u00A0";

    // Tapping the word itself in Edit Chords mode also opens the chord input
    wordEl.addEventListener("click", () => {
      if (editChordsMode) {
        openInlineChordEditor(chordCell, slotKey);
      }
    });

    slot.appendChild(chordCell);
    slot.appendChild(wordEl);
    return slot;
  }

  function createChordChip(slotKey, chordVal) {
    const chip = document.createElement("button");
    chip.type = "button";
    chip.className = chordVal ? "chord-chip" : "chord-chip empty-slot";
    chip.textContent = chordVal || "+";
    chip.title = chordVal ? `Edit chord "${chordVal}"` : "Add chord here";
    chip.dataset.slotKey = slotKey;

    chip.addEventListener("click", (e) => {
      e.stopPropagation();
      openInlineChordEditor(chip.parentElement, slotKey);
    });

    return chip;
  }

  function openInlineChordEditor(chordCell, slotKey) {
    const song = getActiveSong();
    if (!song || !chordCell) return;

    // If another input is already open, commit it first
    if (activeChordInput && activeChordInput.dataset.slotKey !== slotKey) {
      commitChordInput(activeChordInput);
    }

    const currentVal = (song.chords && song.chords[slotKey]) || "";

    const input = document.createElement("input");
    input.type = "text";
    input.className = "chord-input";
    input.value = currentVal;
    input.placeholder = "Chord";
    input.maxLength = 16;
    input.autocomplete = "off";
    input.setAttribute("autocorrect", "off");
    input.setAttribute("autocapitalize", "none");
    input.setAttribute("spellcheck", "false");
    input.setAttribute("inputmode", "text");
    input.dataset.slotKey = slotKey;

    let committed = false;

    function finish(moveDir = 0) {
      if (committed) return;
      committed = true;
      commitChordInput(input);
      if (moveDir !== 0) {
        focusAdjacentSlot(slotKey, moveDir);
      }
    }

    input.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        finish(0);
      } else if (e.key === "Escape") {
        e.preventDefault();
        committed = true;
        restoreChip(chordCell, slotKey, currentVal);
        if (activeChordInput === input) activeChordInput = null;
      } else if (e.key === "Tab") {
        e.preventDefault();
        finish(e.shiftKey ? -1 : 1);
      }
    });

    input.addEventListener("blur", () => {
      // Small timeout allows quick-symbol buttons to keep focus on the input
      setTimeout(() => {
        if (!committed && document.activeElement !== input) {
          finish(0);
        }
      }, 120);
    });

    chordCell.innerHTML = "";
    chordCell.appendChild(input);
    activeChordInput = input;

    input.focus();
    input.select();
  }

  function commitChordInput(input) {
    const song = getActiveSong();
    const slotKey = input.dataset.slotKey;
    const chordCell = input.parentElement;
    if (!song || !chordCell) return;

    const cleaned = input.value.trim();
    if (!song.chords) song.chords = {};

    if (cleaned) {
      song.chords[slotKey] = cleaned;
    } else {
      delete song.chords[slotKey];
    }

    saveSongs(true);
    restoreChip(chordCell, slotKey, cleaned);
    if (activeChordInput === input) {
      activeChordInput = null;
    }
  }

  function restoreChip(chordCell, slotKey, chordVal) {
    chordCell.innerHTML = "";
    chordCell.appendChild(createChordChip(slotKey, chordVal));
  }

  function focusAdjacentSlot(currentSlotKey, direction) {
    const allSlots = Array.from(lyricsSheet.querySelectorAll(".word-slot"));
    const idx = allSlots.findIndex((el) => el.dataset.slotKey === currentSlotKey);
    if (idx === -1) return;
    const nextEl = allSlots[idx + direction];
    if (!nextEl) return;
    const nextCell = nextEl.querySelector(".chord-cell");
    if (nextCell) {
      openInlineChordEditor(nextCell, nextEl.dataset.slotKey);
    }
  }

  // =========================================================
  // TRANSPOSE HELPER
  // =========================================================

  const NOTES_SHARP = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
  const FLAT_TO_SHARP = {
    Db: "C#",
    Eb: "D#",
    Gb: "F#",
    Ab: "G#",
    Bb: "A#"
  };

  function transposeSingleNote(note, semitones) {
    const normalized = FLAT_TO_SHARP[note] || note;
    const idx = NOTES_SHARP.indexOf(normalized);
    if (idx === -1) return note;
    const nextIdx = (idx + semitones + 12) % 12;
    return NOTES_SHARP[nextIdx];
  }

  function transposeChordSymbol(chord, semitones) {
    if (!chord) return chord;
    return chord.replace(/\b([A-G][#b]?)/g, (match) => transposeSingleNote(match, semitones));
  }

  function transposeActiveSong(semitones) {
    const song = getActiveSong();
    if (!song) return;
    if (activeChordInput) {
      commitChordInput(activeChordInput);
    }
    if (song.key) {
      song.key = transposeChordSymbol(song.key, semitones);
      songKeyInput.value = song.key;
    }
    if (song.chords) {
      Object.keys(song.chords).forEach((k) => {
        song.chords[k] = transposeChordSymbol(song.chords[k], semitones);
      });
    }
    saveSongs(true);
    renderLyricsSheet(song);
  }

  // =========================================================
  // ADD / EDIT / DELETE SONG MODAL
  // =========================================================

  function openAddSongModal() {
    modalEditingSongId = null;
    modalHeading.textContent = "Add Christmas Song";
    modalTitleInput.value = "";
    modalKeyInput.value = "G";
    modalLyricsInput.value = "";
    deleteSongBtn.classList.add("hidden");
    songModal.classList.remove("hidden");
    modalTitleInput.focus();
  }

  function openEditSongModal(song) {
    modalEditingSongId = song.id;
    modalHeading.textContent = "Edit Song Lyrics";
    modalTitleInput.value = song.title;
    modalKeyInput.value = song.key || "";
    modalLyricsInput.value = song.lyrics;
    deleteSongBtn.classList.remove("hidden");
    songModal.classList.remove("hidden");
    modalTitleInput.focus();
  }

  function closeSongModal() {
    songModal.classList.add("hidden");
  }

  function handleSaveSongModal(e) {
    e.preventDefault();
    const title = modalTitleInput.value.trim();
    const key = modalKeyInput.value.trim();
    const lyrics = modalLyricsInput.value.replace(/\r\n/g, "\n").trim();

    if (!title || !lyrics) return;

    if (modalEditingSongId) {
      const song = songs.find((s) => s.id === modalEditingSongId);
      if (song) {
        song.title = title;
        song.key = key;
        song.lyrics = lyrics;
        saveSongs(true);
        activeSongTitle.textContent = song.title;
        songKeyInput.value = song.key;
        renderLyricsSheet(song);
      }
    } else {
      const newSong = {
        id: "song-" + Date.now(),
        title,
        key,
        lyrics,
        chords: {}
      };
      songs.push(newSong);
      saveSongs(true);
      closeSongModal();
      openSong(newSong.id);
      return;
    }

    closeSongModal();
  }

  function handleDeleteSong() {
    if (!modalEditingSongId) return;
    const song = songs.find((s) => s.id === modalEditingSongId);
    if (!song) return;
    const ok = window.confirm(`Delete "${song.title}"?`);
    if (!ok) return;

    songs = songs.filter((s) => s.id !== modalEditingSongId);
    saveSongs(false);
    closeSongModal();
    openSongList();
  }

  // =========================================================
  // EXPORT / IMPORT BACKUP (JSON)
  // =========================================================

  function exportBackup() {
    const blob = new Blob([JSON.stringify(songs, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "anugraha-choir-christmas-chords.json";
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  function importBackup(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        if (!Array.isArray(parsed)) throw new Error("Invalid format");
        songs = parsed;
        saveSongs(false);
        renderSongList(songSearchInput.value);
        window.alert(`Imported ${songs.length} songs successfully.`);
      } catch (err) {
        window.alert("Could not import file. Please select a valid JSON backup.");
      }
    };
    reader.readAsText(file);
  }

  // =========================================================
  // UTILITIES
  // =========================================================

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  // =========================================================
  // EVENT LISTENERS
  // =========================================================

  openLyricsListBtn.addEventListener("click", openSongList);
  backToHomeBtn.addEventListener("click", () => showScreen(homeScreen));
  backToListBtn.addEventListener("click", () => {
    if (activeChordInput) commitChordInput(activeChordInput);
    openSongList();
  });

  songSearchInput.addEventListener("input", () => {
    renderSongList(songSearchInput.value);
  });

  songKeyInput.addEventListener("input", () => {
    const song = getActiveSong();
    if (!song) return;
    song.key = songKeyInput.value.trim();
    saveSongs(true);
  });

  toggleEditChordsBtn.addEventListener("click", () => {
    if (activeChordInput) commitChordInput(activeChordInput);
    editChordsMode = !editChordsMode;
    updateEditModeUI();
  });

  transposeDownBtn.addEventListener("click", () => transposeActiveSong(-1));
  transposeUpBtn.addEventListener("click", () => transposeActiveSong(1));

  fontDownBtn.addEventListener("click", () => {
    prefs.fontSize = Math.max(15, prefs.fontSize - 2);
    savePrefs();
    applyPrefs();
  });

  fontUpBtn.addEventListener("click", () => {
    prefs.fontSize = Math.min(36, prefs.fontSize + 2);
    savePrefs();
    applyPrefs();
  });

  columnsToggleBtn.addEventListener("click", () => {
    prefs.columns = prefs.columns === 2 ? 1 : 2;
    savePrefs();
    applyPrefs();
  });

  editLyricsBtn.addEventListener("click", () => {
    const song = getActiveSong();
    if (song) openEditSongModal(song);
  });

  // Quick-symbol helper buttons for tablet keyboard convenience
  document.querySelectorAll(".sym-btn[data-sym]").forEach((btn) => {
    btn.addEventListener("pointerdown", (e) => e.preventDefault());
    btn.addEventListener("click", () => {
      if (!activeChordInput) return;
      const sym = btn.dataset.sym;
      const start = activeChordInput.selectionStart ?? activeChordInput.value.length;
      const end = activeChordInput.selectionEnd ?? activeChordInput.value.length;
      const val = activeChordInput.value;
      activeChordInput.value = val.slice(0, start) + sym + val.slice(end);
      const pos = start + sym.length;
      activeChordInput.setSelectionRange(pos, pos);
      activeChordInput.focus();
    });
  });

  clearActiveChordBtn.addEventListener("pointerdown", (e) => e.preventDefault());
  clearActiveChordBtn.addEventListener("click", () => {
    if (!activeChordInput) return;
    activeChordInput.value = "";
    commitChordInput(activeChordInput);
  });

  addSongBtn.addEventListener("click", openAddSongModal);
  closeModalBtn.addEventListener("click", closeSongModal);
  cancelModalBtn.addEventListener("click", closeSongModal);
  deleteSongBtn.addEventListener("click", handleDeleteSong);
  songForm.addEventListener("submit", handleSaveSongModal);

  songModal.addEventListener("click", (e) => {
    if (e.target === songModal) closeSongModal();
  });

  exportBtn.addEventListener("click", exportBackup);
  importBtn.addEventListener("click", () => importFileInput.click());
  importFileInput.addEventListener("change", (e) => {
    importBackup(e.target.files[0]);
    importFileInput.value = "";
  });

  themeBtns.forEach((btn) => {
    if (btn) btn.addEventListener("click", toggleTheme);
  });

  // Init
  applyPrefs();
})();
