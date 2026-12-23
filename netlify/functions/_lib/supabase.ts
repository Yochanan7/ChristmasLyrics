import type { Category, Song, SongbookState } from "../../../src/types.ts";
import { createInitialState } from "../../../src/data/seedData.ts";

interface DbCategoryRow {
  id: string;
  name: string;
  description: string;
  pinned: boolean;
  sort_order: number;
}

interface DbSongRow {
  id: string;
  sn: number;
  category_id: string;
  number: string | null;
  type: string | null;
  short_label: string | null;
  title: string;
  artist: string;
  composer: string | null;
  key: string;
  capo: string;
  tempo: string;
  beat: string;
  language: string;
  lyrics: string;
  chord_notes: string;
  chords: Record<string, string> | null;
  pending_lyrics: boolean;
  created_at: number;
  updated_at: number;
}

export function isSupabaseConfigured(): boolean {
  return Boolean(
    process.env.SUPABASE_URL &&
      (process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_ANON_KEY)
  );
}

export function isSupabaseWriteConfigured(): boolean {
  return Boolean(
    process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY
  );
}

function getBaseUrl(): string {
  return (process.env.SUPABASE_URL || "").replace(/\/+$/, "");
}

async function supabaseFetch<T>(
  path: string,
  options: {
    method?: string;
    body?: unknown;
    useServiceRole?: boolean;
    prefer?: string;
  } = {}
): Promise<T> {
  const baseUrl = getBaseUrl();
  const apiKey = options.useServiceRole
    ? process.env.SUPABASE_SERVICE_ROLE_KEY
    : process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_ANON_KEY;

  if (!baseUrl || !apiKey) {
    throw new Error("Supabase environment variables are not configured.");
  }

  const headers: Record<string, string> = {
    apikey: apiKey,
    Authorization: `Bearer ${apiKey}`,
    "Content-Type": "application/json",
  };
  if (options.prefer) {
    headers.Prefer = options.prefer;
  }

  const res = await fetch(`${baseUrl}/rest/v1/${path}`, {
    method: options.method || "GET",
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Supabase REST ${res.status}: ${errText}`);
  }

  const text = await res.text();
  return (text ? JSON.parse(text) : null) as T;
}

function toCategory(row: DbCategoryRow): Category {
  return {
    id: row.id,
    name: row.name,
    description: row.description || "",
    pinned: Boolean(row.pinned),
    order: Number(row.sort_order ?? 0),
  };
}

export function toDbCategory(cat: Category): DbCategoryRow {
  return {
    id: cat.id,
    name: cat.name,
    description: cat.description || "",
    pinned: Boolean(cat.pinned),
    sort_order: Number(cat.order ?? 0),
  };
}

function toSong(row: DbSongRow): Song {
  return {
    id: row.id,
    sn: Number(row.sn),
    categoryId: row.category_id,
    number: row.number ?? undefined,
    type: (row.type as Song["type"]) ?? undefined,
    shortLabel: row.short_label ?? undefined,
    title: row.title,
    artist: row.artist || "",
    composer: row.composer ?? undefined,
    key: row.key || "",
    capo: row.capo || "None",
    tempo: row.tempo || "",
    beat: row.beat || "",
    language: row.language || "Nepali",
    lyrics: row.lyrics || "",
    chordNotes: row.chord_notes || "",
    chords: row.chords || {},
    pendingLyrics: Boolean(row.pending_lyrics),
    createdAt: Number(row.created_at || Date.now()),
    updatedAt: Number(row.updated_at || row.created_at || Date.now()),
  };
}

export function toDbSong(song: Song): DbSongRow {
  const now = Date.now();
  return {
    id: song.id,
    sn: Number(song.sn),
    category_id: song.categoryId,
    number: song.number ?? null,
    type: song.type ?? null,
    short_label: song.shortLabel ?? null,
    title: song.title,
    artist: song.artist || "",
    composer: song.composer ?? null,
    key: song.key || "",
    capo: song.capo || "None",
    tempo: song.tempo || "",
    beat: song.beat || "",
    language: song.language || "Nepali",
    lyrics: song.lyrics || "",
    chord_notes: song.chordNotes || "",
    chords: song.chords || {},
    pending_lyrics: Boolean(song.pendingLyrics),
    created_at: Number(song.createdAt || now),
    updated_at: Number(song.updatedAt || now),
  };
}

export async function fetchSongbookFromSupabase(): Promise<SongbookState> {
  let categoryRows = await supabaseFetch<DbCategoryRow[]>(
    "categories?select=*&order=sort_order.asc"
  );
  let songRows = await supabaseFetch<DbSongRow[]>(
    "songs?select=*&order=sn.asc"
  );

  // Auto-seed initial 13 Christmas songs if database is empty and service role is available
  if (
    categoryRows.length === 0 &&
    songRows.length === 0 &&
    isSupabaseWriteConfigured()
  ) {
    const initial = createInitialState();
    await supabaseFetch("categories", {
      method: "POST",
      body: initial.categories.map(toDbCategory),
      useServiceRole: true,
      prefer: "resolution=merge-duplicates",
    });
    await supabaseFetch("songs", {
      method: "POST",
      body: initial.songs.map(toDbSong),
      useServiceRole: true,
      prefer: "resolution=merge-duplicates",
    });
    categoryRows = await supabaseFetch<DbCategoryRow[]>(
      "categories?select=*&order=sort_order.asc"
    );
    songRows = await supabaseFetch<DbSongRow[]>(
      "songs?select=*&order=sn.asc"
    );
  }

  return {
    version: 7,
    categories: categoryRows.map(toCategory),
    songs: songRows.map(toSong),
  };
}

export async function upsertCategories(categories: Category[]): Promise<void> {
  if (categories.length === 0) return;
  await supabaseFetch("categories", {
    method: "POST",
    body: categories.map(toDbCategory),
    useServiceRole: true,
    prefer: "resolution=merge-duplicates",
  });
}

export async function deleteCategoryAndReassign(
  categoryId: string,
  fallbackCategoryId: string
): Promise<void> {
  await supabaseFetch(
    `songs?category_id=eq.${encodeURIComponent(categoryId)}`,
    {
      method: "PATCH",
      body: { category_id: fallbackCategoryId },
      useServiceRole: true,
    }
  );
  await supabaseFetch(
    `categories?id=eq.${encodeURIComponent(categoryId)}`,
    {
      method: "DELETE",
      useServiceRole: true,
    }
  );
}

export async function upsertSongs(songs: Song[]): Promise<void> {
  if (songs.length === 0) return;
  await supabaseFetch("songs", {
    method: "POST",
    body: songs.map(toDbSong),
    useServiceRole: true,
    prefer: "resolution=merge-duplicates",
  });
}

export async function deleteSongById(songId: string): Promise<void> {
  await supabaseFetch(`songs?id=eq.${encodeURIComponent(songId)}`, {
    method: "DELETE",
    useServiceRole: true,
  });
}
