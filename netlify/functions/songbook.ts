import { jsonResponse } from "./_lib/auth.ts";
import {
  fetchSongbookFromSupabase,
  isSupabaseConfigured,
} from "./_lib/supabase.ts";

export default async function handler(req: Request): Promise<Response> {
  if (req.method !== "GET") {
    return jsonResponse({ error: "Method not allowed" }, 405);
  }

  if (!isSupabaseConfigured()) {
    return jsonResponse({
      cloudEnabled: false,
      categories: [],
      songs: [],
    });
  }

  try {
    const state = await fetchSongbookFromSupabase();
    return jsonResponse({
      cloudEnabled: true,
      ...state,
    });
  } catch (err) {
    console.error("Failed to fetch songbook from Supabase:", err);
    return jsonResponse(
      {
        error: "Unable to load cloud songbook",
        cloudEnabled: false,
      },
      502
    );
  }
}
