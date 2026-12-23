import React, { useEffect, useRef, useState } from "react";
import {
  Check,
  ChevronDown,
  ChevronUp,
  Cloud,
  CloudOff,
  FolderKanban,
  HardDrive,
  Lock,
  LockOpen,
  Maximize2,
  Minus,
  Moon,
  Music,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  Sun,
} from "lucide-react";
import { DisplayPreferences } from "../types";
import { CloudStatus } from "../hooks/useSongbookState";

interface GlobalToolbarProps {
  view: "setlist" | "categories";
  hasSelectedSongMobile: boolean;
  canFullscreen: boolean;
  settingsExpanded: boolean;
  onToggleSettingsExpanded: () => void;
  onEnterFullscreen: () => void;
  onBackToSetlistList: () => void;
  onNavigateView: (view: "setlist" | "categories") => void;
  onJumpToSn: (sn: number) => void;
  displayPrefs: DisplayPreferences;
  onUpdateDisplayPrefs: (patch: Partial<DisplayPreferences>) => void;
  isAdmin: boolean;
  cloudStatus: CloudStatus;
  onRequestAddSong: () => void;
  onOpenAdminUnlock: () => void;
  onLockAdmin: () => void;
}

export const GlobalToolbar: React.FC<GlobalToolbarProps> = ({
  view,
  hasSelectedSongMobile,
  canFullscreen,
  settingsExpanded,
  onToggleSettingsExpanded,
  onEnterFullscreen,
  onBackToSetlistList,
  onNavigateView,
  onJumpToSn,
  displayPrefs,
  onUpdateDisplayPrefs,
  isAdmin,
  cloudStatus,
  onRequestAddSong,
  onOpenAdminUnlock,
  onLockAdmin,
}) => {
  const [snInput, setSnInput] = useState("");
  const [sizeMenuOpen, setSizeMenuOpen] = useState(false);
  const [popoverLeft, setPopoverLeft] = useState<number>(0);
  const sizeMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!sizeMenuOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (
        sizeMenuRef.current &&
        !sizeMenuRef.current.contains(e.target as Node)
      ) {
        setSizeMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [sizeMenuOpen]);

  const toggleSizeMenu = () => {
    if (!sizeMenuOpen && sizeMenuRef.current) {
      const rect = sizeMenuRef.current.getBoundingClientRect();
      const popWidth = Math.min(264, window.innerWidth - 24);
      const preferredLeft = rect.right - popWidth;
      const clampedLeft = Math.max(
        12,
        Math.min(preferredLeft, window.innerWidth - popWidth - 12)
      );
      setPopoverLeft(Math.round(clampedLeft - rect.left));
    }
    setSizeMenuOpen((v) => !v);
  };

  const handleSnSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = Number.parseInt(snInput.trim(), 10);
    if (!Number.isFinite(parsed) || parsed <= 0) return;
    onJumpToSn(parsed);
    setSnInput("");
  };

  const statusMeta = {
    cloud: { icon: <Cloud size={14} />, label: "Live Sync" },
    syncing: { icon: <Cloud size={14} />, label: "Syncing" },
    local: { icon: <HardDrive size={14} />, label: "Local Mode" },
    offline: { icon: <CloudOff size={14} />, label: "Offline Cache" },
  }[cloudStatus];

  return (
    <header className="global-topbar">
      <div className="global-topbar-inner">
        <div className="global-topbar-slim">
          <div className="topbar-brand-group">
            {view === "setlist" && hasSelectedSongMobile ? (
              <button
                type="button"
                className="btn btn-secondary mobile-only-btn"
                onClick={onBackToSetlistList}
              >
                <span>Setlist</span>
              </button>
            ) : null}

            <button
              type="button"
              className="brand-mark-btn"
              onClick={() => {
                onNavigateView("setlist");
                onBackToSetlistList();
              }}
              title="Anugraha Choir Setlist"
            >
              <span className="brand-blocks" aria-hidden="true">
                <span className="blk blk-red" />
                <span className="blk blk-yellow" />
                <span className="blk blk-blue" />
              </span>
              <span className="brand-text">
                <span className="brand-title">Anugraha Choir</span>
                <span className="brand-sub">Christmas Songbook</span>
              </span>
            </button>
          </div>

          <div className="topbar-primary-actions">
            <form className="sn-jump-form" onSubmit={handleSnSubmit}>
              <label htmlFor="global-sn-jump" className="sn-jump-label">
                SN
              </label>
              <input
                id="global-sn-jump"
                type="number"
                min={1}
                inputMode="numeric"
                className="sn-jump-input"
                value={snInput}
                onChange={(e) => setSnInput(e.target.value)}
                placeholder="#"
                aria-label="Jump to song by SN number"
              />
              <button type="submit" className="sn-jump-btn">
                Go
              </button>
            </form>

            {canFullscreen && (
              <button
                type="button"
                className="btn btn-secondary"
                onClick={onEnterFullscreen}
                title="Full screen (chords & lyrics only)"
                aria-label="Full screen mode"
              >
                <Maximize2 size={15} />
                <span className="hide-md">Full Screen</span>
              </button>
            )}

            <button
              type="button"
              className="btn btn-primary"
              onClick={onRequestAddSong}
              title={
                isAdmin
                  ? "Add a new song"
                  : "Enter admin code to add or edit songs"
              }
            >
              <Plus size={16} />
              <span className="hide-xs">Add Song</span>
            </button>

            <button
              type="button"
              className={`btn btn-secondary ${
                settingsExpanded ? "is-active-nav" : ""
              }`}
              onClick={onToggleSettingsExpanded}
              aria-expanded={settingsExpanded}
              aria-controls="topbar-settings-drawer"
              title={
                settingsExpanded ? "Collapse settings menu" : "Expand settings menu"
              }
            >
              <SlidersHorizontal size={15} />
              <span className="hide-sm">Settings</span>
              {settingsExpanded ? (
                <ChevronUp size={15} />
              ) : (
                <ChevronDown size={15} />
              )}
            </button>
          </div>
        </div>

        {settingsExpanded && (
          <div
            id="topbar-settings-drawer"
            className="global-topbar-settings"
            role="region"
            aria-label="Songbook display and admin settings"
          >
            <button
              type="button"
              className={`btn btn-secondary ${
                view === "categories" ? "is-active-nav" : ""
              }`}
              onClick={() =>
                onNavigateView(view === "categories" ? "setlist" : "categories")
              }
              title={
                view === "categories"
                  ? "Back to Setlist"
                  : "View All Categories"
              }
            >
              <FolderKanban size={15} />
              <span>
                {view === "categories" ? "Setlist" : "Categories"}
              </span>
            </button>

            <button
              type="button"
              className={`btn ${
                displayPrefs.showChords ? "btn-blue" : "btn-secondary"
              }`}
              onClick={() =>
                onUpdateDisplayPrefs({ showChords: !displayPrefs.showChords })
              }
              aria-pressed={displayPrefs.showChords}
              title="Toggle chords on or off"
            >
              <Music size={15} />
              <span>Chords {displayPrefs.showChords ? "ON" : "OFF"}</span>
            </button>

            <div className="size-popover-wrap" ref={sizeMenuRef}>
              <button
                type="button"
                className={`btn btn-secondary ${
                  sizeMenuOpen ? "is-active-nav" : ""
                }`}
                onClick={toggleSizeMenu}
                aria-expanded={sizeMenuOpen}
                title="Adjust lyrics & chord sizes"
              >
                <SlidersHorizontal size={15} />
                <span>
                  Aa {displayPrefs.lyricSize}/{displayPrefs.chordSize}
                </span>
              </button>

              {sizeMenuOpen && (
                <div
                  className="size-popover"
                  style={{ left: `${popoverLeft}px`, right: "auto" }}
                  role="dialog"
                  aria-label="Typography size controls"
                >
                  <div className="size-control-row">
                    <div>
                      <div className="size-control-title">Lyrics Size</div>
                      <div className="size-control-value">
                        {displayPrefs.lyricSize}px
                      </div>
                    </div>
                    <div className="size-stepper">
                      <button
                        type="button"
                        className="btn btn-icon"
                        aria-label="Decrease lyrics size"
                        onClick={() =>
                          onUpdateDisplayPrefs({
                            lyricSize: Math.max(14, displayPrefs.lyricSize - 2),
                          })
                        }
                      >
                        <Minus size={15} />
                      </button>
                      <button
                        type="button"
                        className="btn btn-icon"
                        aria-label="Increase lyrics size"
                        onClick={() =>
                          onUpdateDisplayPrefs({
                            lyricSize: Math.min(36, displayPrefs.lyricSize + 2),
                          })
                        }
                      >
                        <Plus size={15} />
                      </button>
                    </div>
                  </div>

                  <div className="size-control-row">
                    <div>
                      <div className="size-control-title">Chord Size</div>
                      <div className="size-control-value">
                        {displayPrefs.chordSize}px
                      </div>
                    </div>
                    <div className="size-stepper">
                      <button
                        type="button"
                        className="btn btn-icon"
                        aria-label="Decrease chord size"
                        onClick={() =>
                          onUpdateDisplayPrefs({
                            chordSize: Math.max(11, displayPrefs.chordSize - 1),
                          })
                        }
                      >
                        <Minus size={15} />
                      </button>
                      <button
                        type="button"
                        className="btn btn-icon"
                        aria-label="Increase chord size"
                        onClick={() =>
                          onUpdateDisplayPrefs({
                            chordSize: Math.min(28, displayPrefs.chordSize + 1),
                          })
                        }
                      >
                        <Plus size={15} />
                      </button>
                    </div>
                  </div>

                  <div className="size-popover-footer">
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() =>
                        onUpdateDisplayPrefs({ lyricSize: 20, chordSize: 16 })
                      }
                    >
                      <RotateCcw size={13} />
                      <span>Reset</span>
                    </button>
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={() => setSizeMenuOpen(false)}
                    >
                      <Check size={13} />
                      <span>Done</span>
                    </button>
                  </div>
                </div>
              )}
            </div>

            <button
              type="button"
              className="btn btn-secondary btn-icon"
              onClick={() =>
                onUpdateDisplayPrefs({
                  theme: displayPrefs.theme === "paper" ? "dark" : "paper",
                })
              }
              title={
                displayPrefs.theme === "paper"
                  ? "Switch to Dark Stage"
                  : "Switch to Light Surface"
              }
              aria-label="Toggle color theme"
            >
              {displayPrefs.theme === "paper" ? (
                <Moon size={16} />
              ) : (
                <Sun size={16} />
              )}
            </button>

            <span
              className={`cloud-pill status-${cloudStatus}`}
              title={statusMeta.label}
            >
              {statusMeta.icon}
              <span>{statusMeta.label}</span>
            </span>

            {isAdmin ? (
              <button
                type="button"
                className="btn btn-yellow"
                onClick={onLockAdmin}
                title="Admin unlocked — click to lock"
              >
                <LockOpen size={15} />
                <span>Admin (Lock)</span>
              </button>
            ) : (
              <button
                type="button"
                className="btn btn-secondary"
                onClick={onOpenAdminUnlock}
                title="Unlock Admin mode"
              >
                <Lock size={15} />
                <span>Admin</span>
              </button>
            )}
          </div>
        )}
      </div>
    </header>
  );
};
