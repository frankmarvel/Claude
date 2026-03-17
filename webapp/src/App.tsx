import { useState, useEffect, useCallback } from "react";
import { useNotes } from "./hooks/useNotes";
import Sidebar from "./components/Sidebar";
import Toolbar from "./components/Toolbar";
import NoteEditor from "./components/NoteEditor";
import NotePreview from "./components/NotePreview";
import AIPanel from "./components/AIPanel";
import ImageTo3D from "./components/ImageTo3D";
import SettingsModal from "./components/SettingsModal";
import type { ViewMode, AppSettings } from "./types";

const SETTINGS_KEY = "obsidian-web-settings";

const DEFAULT_SETTINGS: AppSettings = {
  apiKey: "",
  model: "claude-opus-4-6",
  systemPrompt:
    "You are a knowledgeable assistant helping with note-taking. " +
    "Be concise, clear, and helpful. When referencing note content, be specific.",
};

function loadSettings(): AppSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    return raw ? { ...DEFAULT_SETTINGS, ...JSON.parse(raw) } : DEFAULT_SETTINGS;
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export default function App() {
  const {
    notes,
    activeNote,
    activeNoteId,
    setActiveNoteId,
    createNote,
    updateNote,
    deleteNote,
    searchNotes,
    openOrCreateNoteByTitle,
  } = useNotes();

  const [viewMode, setViewMode] = useState<ViewMode>("split");
  const [aiOpen, setAiOpen] = useState(false);
  const [image3DOpen, setImage3DOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settings, setSettings] = useState<AppSettings>(loadSettings);

  const handleSaveSettings = (newSettings: AppSettings) => {
    setSettings(newSettings);
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(newSettings));
  };

  const handleNewNote = useCallback(() => {
    createNote("Untitled");
  }, [createNote]);

  const handleWikiLinkClick = useCallback(
    (title: string) => {
      openOrCreateNoteByTitle(title);
    },
    [openOrCreateNoteByTitle]
  );

  // Global keyboard shortcuts
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey) {
        switch (e.key) {
          case "n":
            e.preventDefault();
            handleNewNote();
            break;
          case "e":
            e.preventDefault();
            setViewMode((m) => (m === "edit" ? "preview" : "edit"));
            break;
        }
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [handleNewNote]);

  return (
    <div className="app">
      <Toolbar
        viewMode={viewMode}
        onViewModeChange={setViewMode}
        onNewNote={handleNewNote}
        onToggleAI={() => setAiOpen((v) => !v)}
        aiOpen={aiOpen}
        onToggleImage3D={() => setImage3DOpen((v) => !v)}
        image3DOpen={image3DOpen}
        onToggleSettings={() => setSettingsOpen(true)}
      />

      <div className="app-body">
        <Sidebar
          notes={notes}
          activeNoteId={activeNoteId}
          onSelectNote={setActiveNoteId}
          onCreateNote={handleNewNote}
          onDeleteNote={deleteNote}
          onSearch={searchNotes}
        />

        <main className={`main-area view-${viewMode}`}>
          {activeNote ? (
            <>
              {(viewMode === "edit" || viewMode === "split") && (
                <NoteEditor
                  key={activeNote.id}
                  note={activeNote}
                  onUpdate={(changes) => updateNote(activeNote.id, changes)}
                />
              )}
              {(viewMode === "preview" || viewMode === "split") && (
                <NotePreview
                  note={activeNote}
                  onWikiLinkClick={handleWikiLinkClick}
                />
              )}
            </>
          ) : (
            <div className="empty-state">
              <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" opacity="0.3">
                <path d="M14.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7.5L14.5 2z" />
                <polyline points="14 2 14 8 20 8" />
              </svg>
              <p>No note selected</p>
              <button className="btn-primary" onClick={handleNewNote}>
                Create a note
              </button>
            </div>
          )}
        </main>

        {aiOpen && (
          <AIPanel
            activeNote={activeNote}
            settings={settings}
            onClose={() => setAiOpen(false)}
          />
        )}

        {image3DOpen && (
          <ImageTo3D
            settings={settings}
            onClose={() => setImage3DOpen(false)}
          />
        )}
      </div>

      {settingsOpen && (
        <SettingsModal
          settings={settings}
          onSave={handleSaveSettings}
          onClose={() => setSettingsOpen(false)}
        />
      )}
    </div>
  );
}
