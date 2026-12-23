export interface ParsedBulkSong {
  title: string;
  artist: string;
}

/**
 * Parses plain numbered or bulleted lists into song titles and optional artists.
 * Supports formats like:
 * - "1. भजन 40 — aarda nishama"
 * - "2) Christmas Bada Din (Adrian Dewan)"
 * - "3. Song Title - Artist Name"
 * - "- Song Title"
 */
export function parseBulkSongList(rawText: string): ParsedBulkSong[] {
  const lines = rawText
    .replace(/\r\n/g, "\n")
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);

  const results: ParsedBulkSong[] = [];

  for (const line of lines) {
    // Strip leading numbering like "1.", "12)", "3 -", "•", "-"
    let cleaned = line.replace(/^(?:\d+[.)]\s*|\d+\s+-\s+|[-•*]\s+)/, "").trim();
    if (!cleaned) continue;

    let title = cleaned;
    let artist = "";

    // Check trailing parenthetical artist: "Title (Artist Name)"
    const parenMatch = cleaned.match(/^(.+?)\s*\(([^()]{2,60})\)\s*$/);
    if (parenMatch) {
      title = parenMatch[1].trim();
      artist = parenMatch[2].trim();
    } else if (cleaned.includes(" | ")) {
      const [left, ...rest] = cleaned.split(" | ");
      title = left.trim();
      artist = rest.join(" | ").trim();
    }

    if (title) {
      results.push({ title, artist });
    }
  }

  return results;
}
