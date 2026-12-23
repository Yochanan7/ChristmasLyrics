export interface Category {
  id: string;
  name: string;
  description: string;
  pinned?: boolean;
  order: number;
}

export interface Song {
  id: string;
  /** Sequential Setlist Serial Number (1, 2, 3...) for direct navigation */
  sn: number;
  categoryId: string;
  /** Optional hymnal / bhajan number (e.g. "40", "480") */
  number?: string;
  type?: "Bhajan" | "Carol" | "Song";
  shortLabel?: string;
  title: string;
  artist: string;
  composer?: string;
  key: string;
  capo: string;
  tempo: string;
  beat?: string;
  language?: string;
  lyrics: string;
  chordNotes: string;
  /** Inline chords mapped by "lineIndex:wordIndex" -> chord symbol */
  chords: Record<string, string>;
  pendingLyrics?: boolean;
  createdAt: number;
  updatedAt?: number;
}

export interface SongbookState {
  version: number;
  categories: Category[];
  songs: Song[];
}

export type SongViewMode = "chords" | "notes";

export type AccidentalPref = "auto" | "sharp" | "flat";

export interface DisplayPreferences {
  lyricSize: number;
  chordSize: number;
  showChords: boolean;
  theme: "paper" | "dark";
  columns: 1 | 2;
  accidentalPref: AccidentalPref;
}
