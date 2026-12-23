import React, { useMemo, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  ChevronRight,
  Download,
  ListPlus,
  Pencil,
  Pin,
  Plus,
  Search,
  Upload,
  X,
} from "lucide-react";
import { Category, Song } from "../types";

interface CategoriesViewProps {
  categories: Category[];
  songs: Song[];
  searchQuery: string;
  isAdmin: boolean;
  onSearchChange: (q: string) => void;
  onSelectCategory: (categoryId: string) => void;
  onSelectSongDirect: (categoryId: string, songId: string) => void;
  onAddCategory: () => void;
  onRenameCategory: (category: Category) => void;
  onReorderCategory: (categoryId: string, direction: -1 | 1) => void;
  onDragReorder: (sourceId: string, targetId: string) => void;
  onOpenBulkImport: () => void;
  onExportBackup: () => void;
  onImportBackup: (file: File) => void;
}

export const CategoriesView: React.FC<CategoriesViewProps> = ({
  categories,
  songs,
  searchQuery,
  isAdmin,
  onSearchChange,
  onSelectCategory,
  onSelectSongDirect,
  onAddCategory,
  onRenameCategory,
  onReorderCategory,
  onDragReorder,
  onOpenBulkImport,
  onExportBackup,
  onImportBackup,
}) => {
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [dragOverId, setDragOverId] = useState<string | null>(null);

  const sortedCategories = useMemo(() => {
    return [...categories].sort((a, b) => {
      if (a.pinned && !b.pinned) return -1;
      if (!a.pinned && b.pinned) return 1;
      return a.order - b.order;
    });
  }, [categories]);

  const songsByCategory = useMemo(() => {
    const map = new Map<string, Song[]>();
    for (const song of songs) {
      const list = map.get(song.categoryId) || [];
      list.push(song);
      map.set(song.categoryId, list);
    }
    return map;
  }, [songs]);

  const categoryNameMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const cat of categories) map.set(cat.id, cat.name);
    return map;
  }, [categories]);

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const matchingSongs = useMemo(() => {
    if (!normalizedQuery) return [];
    return songs
      .filter((song) => {
        const catName = categoryNameMap.get(song.categoryId) || "";
        return (
          String(song.sn) === normalizedQuery ||
          `sn ${song.sn}`.includes(normalizedQuery) ||
          song.title.toLowerCase().includes(normalizedQuery) ||
          (song.shortLabel || "").toLowerCase().includes(normalizedQuery) ||
          (song.number || "").toLowerCase().includes(normalizedQuery) ||
          song.artist.toLowerCase().includes(normalizedQuery) ||
          catName.toLowerCase().includes(normalizedQuery)
        );
      })
      .sort((a, b) => a.sn - b.sn);
  }, [songs, normalizedQuery, categoryNameMap]);

  const visibleCategories = useMemo(() => {
    if (!normalizedQuery) return sortedCategories;
    return sortedCategories.filter((cat) => {
      if (
        cat.name.toLowerCase().includes(normalizedQuery) ||
        cat.description.toLowerCase().includes(normalizedQuery)
      ) {
        return true;
      }
      const catSongs = songsByCategory.get(cat.id) || [];
      return catSongs.some(
        (s) =>
          String(s.sn) === normalizedQuery ||
          s.title.toLowerCase().includes(normalizedQuery) ||
          (s.shortLabel || "").toLowerCase().includes(normalizedQuery) ||
          (s.number || "").toLowerCase().includes(normalizedQuery) ||
          s.artist.toLowerCase().includes(normalizedQuery)
      );
    });
  }, [sortedCategories, normalizedQuery, songsByCategory]);

  return (
    <main className="container">
      <section className="categories-hero">
        <div className="categories-hero-title">
          <span className="section-label">Songbook Directory</span>
          <h1 className="page-title">Categories &amp; Setlists</h1>
        </div>

        <div className="categories-hero-actions">
          <div className="search-wrap">
            <Search size={17} className="search-icon" />
            <input
              type="search"
              className="search-input"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Search SN #, भजन, title, artist..."
              autoComplete="off"
            />
            {searchQuery && (
              <button
                type="button"
                className="search-clear"
                onClick={() => onSearchChange("")}
                aria-label="Clear search"
              >
                <X size={16} />
              </button>
            )}
          </div>

          <div className="categories-admin-bar">
            {isAdmin && (
              <>
                <button
                  type="button"
                  className="btn btn-blue"
                  onClick={onAddCategory}
                >
                  <Plus size={16} />
                  <span>Category</span>
                </button>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={onOpenBulkImport}
                >
                  <ListPlus size={16} />
                  <span>Bulk Import</span>
                </button>
                <label
                  className="btn btn-secondary"
                  title="Import JSON backup"
                >
                  <Upload size={16} />
                  <span>Restore</span>
                  <input
                    type="file"
                    accept="application/json"
                    hidden
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) onImportBackup(file);
                      e.target.value = "";
                    }}
                  />
                </label>
              </>
            )}
            <button
              type="button"
              className="btn btn-secondary"
              onClick={onExportBackup}
              title="Download JSON backup"
            >
              <Download size={16} />
              <span>Export</span>
            </button>
          </div>
        </div>
      </section>

      {normalizedQuery && (
        <section className="search-results-box" aria-label="Matching songs">
          <div className="section-bar">
            <span className="section-label">
              Matching Songs ({matchingSongs.length})
            </span>
          </div>
          {matchingSongs.length === 0 ? (
            <p className="cat-desc" style={{ marginTop: 10 }}>
              No songs match &ldquo;{searchQuery}&rdquo;.
            </p>
          ) : (
            <div className="search-results-list">
              {matchingSongs.map((song) => (
                <button
                  key={song.id}
                  type="button"
                  className="search-song-row"
                  onClick={() => onSelectSongDirect(song.categoryId, song.id)}
                >
                  <div className="search-song-left">
                    <span className="song-row-sn">SN {song.sn}</span>
                    <div>
                      <div className="search-song-title">{song.title}</div>
                      <div className="search-song-meta">
                        {categoryNameMap.get(song.categoryId)}
                        {song.artist ? ` • ${song.artist}` : ""}
                        {song.key ? ` • Key ${song.key}` : ""}
                      </div>
                    </div>
                  </div>
                  <ChevronRight size={18} />
                </button>
              ))}
            </div>
          )}
        </section>
      )}

      <div className="section-bar">
        <span className="section-label">
          {visibleCategories.length} Categor
          {visibleCategories.length === 1 ? "y" : "ies"} • {songs.length} Total
          Songs
        </span>
      </div>

      <section
        className={`categories-grid ${
          visibleCategories.length === 1 ? "single-category" : ""
        }`}
        aria-label="Song categories"
      >
        {visibleCategories.map((cat, idx) => {
          const catSongs = (songsByCategory.get(cat.id) || []).sort(
            (a, b) => a.sn - b.sn
          );
          const isPinned = Boolean(cat.pinned);
          const nonPinnedIndex = sortedCategories
            .filter((c) => !c.pinned)
            .findIndex((c) => c.id === cat.id);
          const nonPinnedCount = sortedCategories.filter(
            (c) => !c.pinned
          ).length;

          return (
            <div
              key={cat.id}
              role="button"
              tabIndex={0}
              draggable={isAdmin && !isPinned}
              onDragStart={() => {
                if (isAdmin && !isPinned) setDraggedId(cat.id);
              }}
              onDragOver={(e) => {
                if (isAdmin && !isPinned && draggedId && draggedId !== cat.id) {
                  e.preventDefault();
                  setDragOverId(cat.id);
                }
              }}
              onDragLeave={() => {
                if (dragOverId === cat.id) setDragOverId(null);
              }}
              onDrop={(e) => {
                e.preventDefault();
                if (isAdmin && !isPinned && draggedId && draggedId !== cat.id) {
                  onDragReorder(draggedId, cat.id);
                }
                setDraggedId(null);
                setDragOverId(null);
              }}
              onDragEnd={() => {
                setDraggedId(null);
                setDragOverId(null);
              }}
              className={`category-card ${isPinned ? "pinned" : ""} ${
                dragOverId === cat.id ? "drag-over" : ""
              }`}
              onClick={() => onSelectCategory(cat.id)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  onSelectCategory(cat.id);
                }
              }}
            >
              <div>
                <div className="cat-card-top">
                  <div className="cat-badges">
                    {isPinned ? (
                      <span className="badge-primary">
                        <Pin size={12} />
                        Primary Setlist
                      </span>
                    ) : (
                      <span className="badge-rank">#{idx + 1}</span>
                    )}
                    <span className="badge-count">
                      {catSongs.length}{" "}
                      {catSongs.length === 1 ? "song" : "songs"}
                    </span>
                  </div>
                </div>

                <h2 className="cat-title">{cat.name}</h2>
                {cat.description && (
                  <p className="cat-desc">{cat.description}</p>
                )}

                {catSongs.length > 0 && (
                  <div className="cat-preview">
                    {catSongs.slice(0, isPinned ? 5 : 3).map((s) => (
                      <span key={s.id} className="cat-preview-chip">
                        #{s.sn} {s.shortLabel || s.title}
                      </span>
                    ))}
                    {catSongs.length > (isPinned ? 5 : 3) && (
                      <span className="cat-preview-chip">
                        +{catSongs.length - (isPinned ? 5 : 3)} more
                      </span>
                    )}
                  </div>
                )}
              </div>

              <div className="cat-card-footer">
                <span className="cat-open-hint">
                  Open Setlist <ChevronRight size={15} />
                </span>

                {isAdmin && (
                  <div
                    className="cat-actions"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      className="btn btn-icon btn-secondary"
                      title="Rename category"
                      onClick={() => onRenameCategory(cat)}
                    >
                      <Pencil size={14} />
                    </button>
                    {!isPinned && (
                      <>
                        <button
                          type="button"
                          className="btn btn-icon btn-secondary"
                          title="Move up"
                          disabled={nonPinnedIndex <= 0}
                          onClick={() => onReorderCategory(cat.id, -1)}
                        >
                          <ArrowUp size={14} />
                        </button>
                        <button
                          type="button"
                          className="btn btn-icon btn-secondary"
                          title="Move down"
                          disabled={nonPinnedIndex >= nonPinnedCount - 1}
                          onClick={() => onReorderCategory(cat.id, 1)}
                        >
                          <ArrowDown size={14} />
                        </button>
                      </>
                    )}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </section>
    </main>
  );
};
