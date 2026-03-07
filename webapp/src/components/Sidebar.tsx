import React, { useState, useMemo } from "react";
import type { Note } from "../types";

interface SidebarProps {
  notes: Note[];
  activeNoteId: string | null;
  onSelectNote: (id: string) => void;
  onCreateNote: () => void;
  onDeleteNote: (id: string) => void;
  onSearch: (query: string) => Note[];
}

function formatDate(ts: number): string {
  const d = new Date(ts);
  const now = new Date();
  const diffMs = now.getTime() - d.getTime();
  const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));
  if (diffDays === 0) return "Today";
  if (diffDays === 1) return "Yesterday";
  if (diffDays < 7) return `${diffDays} days ago`;
  return d.toLocaleDateString();
}

function extractPreview(content: string): string {
  const lines = content
    .split("\n")
    .filter((l) => l.trim() && !l.startsWith("#"))
    .slice(0, 2)
    .join(" ");
  return lines.length > 80 ? lines.slice(0, 80) + "…" : lines || "No content";
}

export default function Sidebar({
  notes,
  activeNoteId,
  onSelectNote,
  onCreateNote,
  onDeleteNote,
  onSearch,
}: SidebarProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [contextMenu, setContextMenu] = useState<{
    noteId: string;
    x: number;
    y: number;
  } | null>(null);
  const [selectedTag, setSelectedTag] = useState<string | null>(null);

  const filteredNotes = useMemo(() => {
    let result = searchQuery ? onSearch(searchQuery) : notes;
    if (selectedTag) {
      result = result.filter((n) => n.tags.includes(selectedTag));
    }
    return result;
  }, [searchQuery, notes, onSearch, selectedTag]);

  const allTags = useMemo(() => {
    const tagSet = new Set<string>();
    notes.forEach((n) => n.tags.forEach((t) => tagSet.add(t)));
    return Array.from(tagSet).sort();
  }, [notes]);

  const handleContextMenu = (e: React.MouseEvent, noteId: string) => {
    e.preventDefault();
    setContextMenu({ noteId, x: e.clientX, y: e.clientY });
  };

  const closeContextMenu = () => setContextMenu(null);

  return (
    <aside className="sidebar" onClick={closeContextMenu}>
      <div className="sidebar-header">
        <span className="sidebar-title">Notes</span>
        <button className="icon-btn" onClick={onCreateNote} title="New note (Ctrl+N)">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <line x1="12" y1="5" x2="12" y2="19" />
            <line x1="5" y1="12" x2="19" y2="12" />
          </svg>
        </button>
      </div>

      <div className="search-box">
        <svg className="search-icon" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <circle cx="11" cy="11" r="8" />
          <line x1="21" y1="21" x2="16.65" y2="16.65" />
        </svg>
        <input
          type="text"
          placeholder="Search notes…"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          className="search-input"
        />
        {searchQuery && (
          <button className="search-clear" onClick={() => setSearchQuery("")}>×</button>
        )}
      </div>

      {allTags.length > 0 && (
        <div className="tag-filter">
          <button
            className={`tag-chip ${!selectedTag ? "tag-chip--active" : ""}`}
            onClick={() => setSelectedTag(null)}
          >
            All
          </button>
          {allTags.map((tag) => (
            <button
              key={tag}
              className={`tag-chip ${selectedTag === tag ? "tag-chip--active" : ""}`}
              onClick={() => setSelectedTag(selectedTag === tag ? null : tag)}
            >
              #{tag}
            </button>
          ))}
        </div>
      )}

      <div className="note-list">
        {filteredNotes.length === 0 ? (
          <div className="note-list-empty">
            {searchQuery ? "No notes match your search" : "No notes yet"}
          </div>
        ) : (
          filteredNotes.map((note) => (
            <button
              key={note.id}
              className={`note-item ${note.id === activeNoteId ? "note-item--active" : ""}`}
              onClick={() => onSelectNote(note.id)}
              onContextMenu={(e) => handleContextMenu(e, note.id)}
            >
              <div className="note-item-title">{note.title || "Untitled"}</div>
              <div className="note-item-meta">
                <span className="note-item-date">{formatDate(note.updatedAt)}</span>
                {note.tags.length > 0 && (
                  <span className="note-item-tags">
                    {note.tags.slice(0, 2).map((t) => `#${t}`).join(" ")}
                  </span>
                )}
              </div>
              <div className="note-item-preview">{extractPreview(note.content)}</div>
            </button>
          ))
        )}
      </div>

      <div className="sidebar-footer">
        <span className="note-count">{notes.length} note{notes.length !== 1 ? "s" : ""}</span>
      </div>

      {contextMenu && (
        <>
          <div className="context-overlay" onClick={closeContextMenu} />
          <div
            className="context-menu"
            style={{ top: contextMenu.y, left: contextMenu.x }}
          >
            <button
              className="context-menu-item context-menu-item--danger"
              onClick={() => {
                onDeleteNote(contextMenu.noteId);
                closeContextMenu();
              }}
            >
              🗑 Delete note
            </button>
          </div>
        </>
      )}
    </aside>
  );
}
