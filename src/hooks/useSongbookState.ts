import { useCallback, useEffect, useState } from "react";
import { Category, DisplayPreferences, Song, SongbookState } from "../types";
import {
  AdminSession,
  clearAdminSession,
  loadAdminSession,
  loadCapoMap,
  loadDisplayPreferences,
  loadSongbookState,
  loadTransposeMap,
  normalizeSongbookState,
  saveAdminSession,
  saveCapoMap,
  saveDisplayPreferences,
  saveSongbookState,
  saveTransposeMap,
} from "../utils/storage";

export type CloudStatus = "syncing" | "cloud" | "local" | "offline";

export type AdminMutation =
  | { type: "saveSong"; song: Song }
  | { type: "deleteSong"; songId: string }
  | { type: "saveCategory"; category: Category }
  | { type: "deleteCategory"; categoryId: string; fallbackCategoryId: string }
  | { type: "reorderCategories"; categories: Category[] }
  | { type: "bulkImport"; songs: Song[] }
  | { type: "importBackup"; categories: Category[]; songs: Song[] };

export function useSongbookState() {
  const [state, setState] = useState<SongbookState>(() => loadSongbookState());
  const [cloudStatus, setCloudStatus] = useState<CloudStatus>("syncing");
  const [adminSession, setAdminSession] = useState<AdminSession | null>(() =>
    loadAdminSession()
  );
  const [displayPrefs, setDisplayPrefs] = useState<DisplayPreferences>(() =>
    loadDisplayPreferences()
  );
  const [transposeMap, setTransposeMap] = useState<Record<string, number>>(() =>
    loadTransposeMap()
  );
  const [capoMap, setCapoMap] = useState<Record<string, number>>(() =>
    loadCapoMap()
  );

  useEffect(() => {
    saveSongbookState(state);
  }, [state]);

  useEffect(() => {
    saveDisplayPreferences(displayPrefs);
    document.documentElement.setAttribute("data-theme", displayPrefs.theme);
  }, [displayPrefs]);

  useEffect(() => {
    saveTransposeMap(transposeMap);
  }, [transposeMap]);

  useEffect(() => {
    saveCapoMap(capoMap);
  }, [capoMap]);

  const syncFromCloud = useCallback(async () => {
    if (typeof navigator !== "undefined" && !navigator.onLine) {
      setCloudStatus("offline");
      return;
    }

    try {
      const res = await fetch("/api/songbook", { cache: "no-store" });
      if (!res.ok) {
        setCloudStatus("local");
        return;
      }
      const data = (await res.json()) as {
        cloudEnabled?: boolean;
        categories?: Category[];
        songs?: Song[];
      };

      if (!data.cloudEnabled) {
        setCloudStatus("local");
        return;
      }

      if (
        Array.isArray(data.categories) &&
        data.categories.length > 0 &&
        Array.isArray(data.songs)
      ) {
        setState(
          normalizeSongbookState({
            version: 7,
            categories: data.categories,
            songs: data.songs,
          })
        );
      }
      setCloudStatus("cloud");
    } catch {
      setCloudStatus(
        typeof navigator !== "undefined" && !navigator.onLine
          ? "offline"
          : "local"
      );
    }
  }, []);

  useEffect(() => {
    syncFromCloud();
    const handleOnline = () => {
      syncFromCloud();
    };
    window.addEventListener("online", handleOnline);
    return () => window.removeEventListener("online", handleOnline);
  }, [syncFromCloud]);

  const unlockAdmin = useCallback(async (code: string): Promise<{ ok: boolean; error?: string }> => {
    try {
      const res = await fetch("/api/admin-unlock", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        token?: string;
        expiresAt?: number;
        error?: string;
      };
      if (!res.ok || !data.ok || !data.token || !data.expiresAt) {
        return { ok: false, error: data.error || "Invalid administrator code." };
      }
      const session: AdminSession = {
        token: data.token,
        expiresAt: data.expiresAt,
      };
      saveAdminSession(session);
      setAdminSession(session);
      return { ok: true };
    } catch {
      return {
        ok: false,
        error: "Unable to reach server to verify admin code.",
      };
    }
  }, []);

  const lockAdmin = useCallback(() => {
    clearAdminSession();
    setAdminSession(null);
  }, []);

  const pushAdminMutation = useCallback(
    async (
      mutation: AdminMutation
    ): Promise<{ ok: boolean; cloudSynced: boolean; error?: string }> => {
      if (!adminSession || adminSession.expiresAt <= Date.now()) {
        clearAdminSession();
        setAdminSession(null);
        return {
          ok: false,
          cloudSynced: false,
          error: "Admin session expired. Please unlock again.",
        };
      }

      try {
        const res = await fetch("/api/admin-songbook", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${adminSession.token}`,
          },
          body: JSON.stringify(mutation),
        });

        const data = (await res.json()) as {
          ok?: boolean;
          cloudEnabled?: boolean;
          categories?: Category[];
          songs?: Song[];
          error?: string;
        };

        if (res.status === 401) {
          clearAdminSession();
          setAdminSession(null);
          return {
            ok: false,
            cloudSynced: false,
            error: data.error || "Admin session expired.",
          };
        }

        if (!res.ok) {
          return {
            ok: false,
            cloudSynced: false,
            error: data.error || "Failed to save changes.",
          };
        }

        if (
          data.cloudEnabled &&
          Array.isArray(data.categories) &&
          Array.isArray(data.songs)
        ) {
          setState(
            normalizeSongbookState({
              version: 7,
              categories: data.categories,
              songs: data.songs,
            })
          );
          setCloudStatus("cloud");
          return { ok: true, cloudSynced: true };
        }

        return { ok: true, cloudSynced: false };
      } catch {
        return {
          ok: true,
          cloudSynced: false,
          error: "Saved locally (offline or server unreachable).",
        };
      }
    },
    [adminSession]
  );

  const isAdmin =
    Boolean(adminSession) && (adminSession?.expiresAt ?? 0) > Date.now();

  return {
    state,
    setState,
    cloudStatus,
    syncFromCloud,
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
  };
}
