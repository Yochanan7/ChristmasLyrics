import type { Category, Song } from "../../src/types.ts";
import {
  getBearerToken,
  jsonResponse,
  verifyAdminToken,
} from "./_lib/auth.ts";
import {
  deleteCategoryAndReassign,
  deleteSongById,
  fetchSongbookFromSupabase,
  isSupabaseWriteConfigured,
  upsertCategories,
  upsertSongs,
} from "./_lib/supabase.ts";

type AdminAction =
  | { type: "saveSong"; song: Song }
  | { type: "deleteSong"; songId: string }
  | { type: "saveCategory"; category: Category }
  | { type: "deleteCategory"; categoryId: string; fallbackCategoryId: string }
  | { type: "reorderCategories"; categories: Category[] }
  | { type: "bulkImport"; songs: Song[] }
  | { type: "importBackup"; categories: Category[]; songs: Song[] };

export default async function handler(req: Request): Promise<Response> {
  if (req.method !== "POST") {
    return jsonResponse({ error: "Method not allowed" }, 405);
  }

  const token = getBearerToken(req);
  if (!verifyAdminToken(token)) {
    return jsonResponse(
      { error: "Admin session expired or invalid. Please unlock again." },
      401
    );
  }

  let action: AdminAction;
  try {
    action = (await req.json()) as AdminAction;
  } catch {
    return jsonResponse({ error: "Invalid JSON payload" }, 400);
  }

  if (!isSupabaseWriteConfigured()) {
    return jsonResponse({
      ok: true,
      cloudEnabled: false,
    });
  }

  try {
    switch (action.type) {
      case "saveSong":
        await upsertSongs([action.song]);
        break;
      case "deleteSong":
        await deleteSongById(action.songId);
        break;
      case "saveCategory":
        await upsertCategories([action.category]);
        break;
      case "deleteCategory":
        await deleteCategoryAndReassign(
          action.categoryId,
          action.fallbackCategoryId
        );
        break;
      case "reorderCategories":
        await upsertCategories(action.categories);
        break;
      case "bulkImport":
        await upsertSongs(action.songs);
        break;
      case "importBackup":
        await upsertCategories(action.categories);
        await upsertSongs(action.songs);
        break;
      default:
        return jsonResponse({ error: "Unsupported admin action" }, 400);
    }

    const state = await fetchSongbookFromSupabase();
    return jsonResponse({
      ok: true,
      cloudEnabled: true,
      ...state,
    });
  } catch (err) {
    console.error("Admin songbook mutation failed:", err);
    return jsonResponse(
      {
        error:
          err instanceof Error ? err.message : "Failed to save to cloud database",
      },
      500
    );
  }
}
