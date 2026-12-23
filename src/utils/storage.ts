import { DisplayPreferences, Song, SongbookState } from "../types";
import { createInitialState, SEED_SONGS } from "../data/seedData";

const STORAGE_KEY_V7 = "anugraha_songbook_v7";
const LEGACY_STORAGE_KEY_V6 = "anugraha_songbook_categories_v6";
const PREFS_KEY = "anugraha_display_prefs_v1";
const TRANSPOSE_KEY = "anugraha_transpose_map_v1";
const CAPO_KEY = "anugraha_capo_map_v1";
const ADMIN_SESSION_KEY = "anugraha_admin_session_v1";

const LEGACY_LYRIC_PLACEHOLDERS: Record<string, string> = {
  "bhajan-480":
    "[Chorus]\nHashkheyla gardai...\nTap Edit Text to add full lyrics and tap above any word to enter chords",
  "bhajan-35":
    "[Verse 1]\nHerana aakasaima...\nTap Edit Text to add full lyrics and tap above any word to enter chords",
  "bhajan-49":
    "[Verse 1]\nAaho kati...\nTap Edit Text to add full lyrics and tap above any word to enter chords",
};

export interface AdminSession {
  token: string;
  expiresAt: number;
}

export function normalizeSongbookState(raw: Partial<SongbookState>): SongbookState {
  const initial = createInitialState();
  const categories =
    Array.isArray(raw.categories) && raw.categories.length > 0
      ? raw.categories
      : initial.categories;

  const rawSongs = Array.isArray(raw.songs) ? raw.songs : initial.songs;
  const usedSns = new Set<number>();
  let nextSn = 1;

  const normalizedSongs: Song[] = rawSongs.map((song) => {
    const seedSong = SEED_SONGS.find((seed) => seed.id === song.id);
    const isUntouchedPlaceholder =
      song.lyrics === LEGACY_LYRIC_PLACEHOLDERS[song.id];

    const isLegacyBhajan40 =
      song.id === "bhajan-40" &&
      !song.lyrics.includes("Chord 1 1 only");

    const baseSong: Song =
      seedSong && (isUntouchedPlaceholder || isLegacyBhajan40)
        ? {
            ...song,
            key: seedSong.key,
            capo: seedSong.capo,
            lyrics: seedSong.lyrics,
            chordNotes: seedSong.chordNotes,
            chords: isLegacyBhajan40
              ? {}
              : { ...song.chords, ...seedSong.chords },
          }
        : {
            ...song,
            chords: song.chords || {},
          };

    let sn =
      typeof baseSong.sn === "number" && Number.isInteger(baseSong.sn) && baseSong.sn > 0
        ? baseSong.sn
        : seedSong?.sn ?? 0;

    if (sn <= 0 || usedSns.has(sn)) {
      while (usedSns.has(nextSn)) nextSn++;
      sn = nextSn;
    }
    usedSns.add(sn);

    return {
      ...baseSong,
      sn,
    };
  });

  normalizedSongs.sort((a, b) => a.sn - b.sn || a.createdAt - b.createdAt);

  return {
    version: 7,
    categories,
    songs: normalizedSongs,
  };
}

export function loadSongbookState(): SongbookState {
  try {
    const raw =
      localStorage.getItem(STORAGE_KEY_V7) ||
      localStorage.getItem(LEGACY_STORAGE_KEY_V6);
    if (!raw) return createInitialState();
    const parsed = JSON.parse(raw) as Partial<SongbookState>;
    if (Array.isArray(parsed.categories) && Array.isArray(parsed.songs)) {
      return normalizeSongbookState(parsed);
    }
  } catch (err) {
    console.warn("Failed to parse stored songbook, restoring defaults:", err);
  }
  return createInitialState();
}

export function saveSongbookState(state: SongbookState): void {
  try {
    localStorage.setItem(STORAGE_KEY_V7, JSON.stringify(state));
  } catch (err) {
    console.error("Failed to save songbook state:", err);
  }
}

export function exportSongbookJson(state: SongbookState): void {
  const blob = new Blob([JSON.stringify(state, null, 2)], {
    type: "application/json",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "anugraha-songbook-backup.json";
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export const DEFAULT_DISPLAY_PREFS: DisplayPreferences = {
  lyricSize: 20,
  chordSize: 16,
  showChords: true,
  theme: "paper",
  columns: 2,
  accidentalPref: "auto",
};

export function loadDisplayPreferences(): DisplayPreferences {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<DisplayPreferences>;
      return {
        lyricSize:
          typeof parsed.lyricSize === "number"
            ? Math.min(36, Math.max(14, parsed.lyricSize))
            : DEFAULT_DISPLAY_PREFS.lyricSize,
        chordSize:
          typeof parsed.chordSize === "number"
            ? Math.min(28, Math.max(11, parsed.chordSize))
            : DEFAULT_DISPLAY_PREFS.chordSize,
        showChords:
          typeof parsed.showChords === "boolean"
            ? parsed.showChords
            : DEFAULT_DISPLAY_PREFS.showChords,
        theme:
          parsed.theme === "dark" || parsed.theme === "paper"
            ? parsed.theme
            : DEFAULT_DISPLAY_PREFS.theme,
        columns:
          parsed.columns === 1 || parsed.columns === 2
            ? parsed.columns
            : DEFAULT_DISPLAY_PREFS.columns,
        accidentalPref:
          parsed.accidentalPref === "sharp" ||
          parsed.accidentalPref === "flat" ||
          parsed.accidentalPref === "auto"
            ? parsed.accidentalPref
            : DEFAULT_DISPLAY_PREFS.accidentalPref,
      };
    }
    const legacyTheme = localStorage.getItem("anugraha_theme_v1");
    if (legacyTheme === "dark" || legacyTheme === "paper") {
      return { ...DEFAULT_DISPLAY_PREFS, theme: legacyTheme };
    }
  } catch {}
  return { ...DEFAULT_DISPLAY_PREFS };
}

export function saveDisplayPreferences(prefs: DisplayPreferences): void {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {}
}

export function loadTransposeMap(): Record<string, number> {
  try {
    const raw = localStorage.getItem(TRANSPOSE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const clean: Record<string, number> = {};
    for (const [k, v] of Object.entries(parsed)) {
      if (typeof v === "number" && Number.isFinite(v) && v !== 0) {
        clean[k] = v;
      }
    }
    return clean;
  } catch {
    return {};
  }
}

export function saveTransposeMap(map: Record<string, number>): void {
  try {
    localStorage.setItem(TRANSPOSE_KEY, JSON.stringify(map));
  } catch {}
}

export function loadCapoMap(): Record<string, number> {
  try {
    const raw = localStorage.getItem(CAPO_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const clean: Record<string, number> = {};
    for (const [k, v] of Object.entries(parsed)) {
      if (typeof v === "number" && Number.isInteger(v) && v > 0 && v <= 9) {
        clean[k] = v;
      }
    }
    return clean;
  } catch {
    return {};
  }
}

export function saveCapoMap(map: Record<string, number>): void {
  try {
    localStorage.setItem(CAPO_KEY, JSON.stringify(map));
  } catch {}
}

export function loadAdminSession(): AdminSession | null {
  try {
    const raw = sessionStorage.getItem(ADMIN_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as AdminSession;
    if (
      parsed &&
      typeof parsed.token === "string" &&
      typeof parsed.expiresAt === "number" &&
      parsed.expiresAt > Date.now()
    ) {
      return parsed;
    }
    sessionStorage.removeItem(ADMIN_SESSION_KEY);
  } catch {}
  return null;
}

export function saveAdminSession(session: AdminSession): void {
  try {
    sessionStorage.setItem(ADMIN_SESSION_KEY, JSON.stringify(session));
  } catch {}
}

export function clearAdminSession(): void {
  try {
    sessionStorage.removeItem(ADMIN_SESSION_KEY);
  } catch {}
}
