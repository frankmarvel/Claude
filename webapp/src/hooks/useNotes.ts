import { useState, useCallback, useEffect } from "react";
import type { Note } from "../types";

const STORAGE_KEY = "obsidian-web-notes";

function generateId(): string {
  return `note-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

function loadNotes(): Note[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function saveNotes(notes: Note[]): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(notes));
}

const WELCOME_NOTE: Note = {
  id: "welcome",
  title: "Welcome to Obsidian Web",
  content: `# Welcome to Obsidian Web

This is a local, browser-based note-taking app inspired by Obsidian.

## Features

- **Markdown editing** with live preview
- **[[Wiki links]]** — type \`[[Note Title]]\` to link between notes
- **Split view** — edit and preview side by side
- **Tags** — add \`#tags\` to your notes for organization
- **Search** — full-text search across all notes
- **Claude AI** — ask Claude questions about your notes (API key required)

## Getting Started

1. Click **New Note** in the sidebar to create a note
2. Toggle between **Edit**, **Preview**, and **Split** modes in the toolbar
3. Click the **AI** button to open the Claude assistant panel
4. Link notes with \`[[Note Title]]\` syntax

## Keyboard Shortcuts

| Shortcut | Action |
|----------|--------|
| \`Ctrl+N\` | New note |
| \`Ctrl+E\` | Toggle edit/preview |
| \`Ctrl+S\` | Save (auto-saves on type) |

## Markdown Examples

**Bold**, *italic*, ~~strikethrough~~

\`\`\`javascript
// Code blocks with syntax highlighting
function hello() {
  console.log("Hello, World!");
}
\`\`\`

> Blockquotes are supported too

- [ ] Task list item
- [x] Completed task

---

Happy note-taking! ✨
`,
  tags: ["welcome", "getting-started"],
  createdAt: Date.now(),
  updatedAt: Date.now(),
};

export function useNotes() {
  const [notes, setNotes] = useState<Note[]>(() => {
    const stored = loadNotes();
    if (stored.length === 0) {
      saveNotes([WELCOME_NOTE]);
      return [WELCOME_NOTE];
    }
    return stored;
  });

  const [activeNoteId, setActiveNoteId] = useState<string | null>(
    () => notes[0]?.id ?? null
  );

  useEffect(() => {
    saveNotes(notes);
  }, [notes]);

  const activeNote = notes.find((n) => n.id === activeNoteId) ?? null;

  const createNote = useCallback((title = "Untitled") => {
    const newNote: Note = {
      id: generateId(),
      title,
      content: `# ${title}\n\n`,
      tags: [],
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    setNotes((prev) => [newNote, ...prev]);
    setActiveNoteId(newNote.id);
    return newNote;
  }, []);

  const updateNote = useCallback((id: string, changes: Partial<Note>) => {
    setNotes((prev) =>
      prev.map((n) =>
        n.id === id ? { ...n, ...changes, updatedAt: Date.now() } : n
      )
    );
  }, []);

  const deleteNote = useCallback(
    (id: string) => {
      setNotes((prev) => {
        const filtered = prev.filter((n) => n.id !== id);
        if (activeNoteId === id) {
          setActiveNoteId(filtered[0]?.id ?? null);
        }
        return filtered;
      });
    },
    [activeNoteId]
  );

  const searchNotes = useCallback(
    (query: string): Note[] => {
      if (!query.trim()) return notes;
      const q = query.toLowerCase();
      return notes.filter(
        (n) =>
          n.title.toLowerCase().includes(q) ||
          n.content.toLowerCase().includes(q) ||
          n.tags.some((t) => t.toLowerCase().includes(q))
      );
    },
    [notes]
  );

  const getNoteByTitle = useCallback(
    (title: string): Note | undefined => {
      return notes.find(
        (n) => n.title.toLowerCase() === title.toLowerCase()
      );
    },
    [notes]
  );

  const openOrCreateNoteByTitle = useCallback(
    (title: string) => {
      const existing = notes.find(
        (n) => n.title.toLowerCase() === title.toLowerCase()
      );
      if (existing) {
        setActiveNoteId(existing.id);
      } else {
        createNote(title);
      }
    },
    [notes, createNote]
  );

  return {
    notes,
    activeNote,
    activeNoteId,
    setActiveNoteId,
    createNote,
    updateNote,
    deleteNote,
    searchNotes,
    getNoteByTitle,
    openOrCreateNoteByTitle,
  };
}
