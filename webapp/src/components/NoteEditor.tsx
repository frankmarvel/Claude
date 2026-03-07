import React, { useRef, useCallback, useEffect } from "react";
import type { Note } from "../types";

interface NoteEditorProps {
  note: Note;
  onUpdate: (changes: Partial<Note>) => void;
}

function extractTagsFromContent(content: string): string[] {
  const tagRegex = /#([a-zA-Z][a-zA-Z0-9_-]*)/g;
  const tags = new Set<string>();
  let match;
  while ((match = tagRegex.exec(content)) !== null) {
    tags.add(match[1]);
  }
  return Array.from(tags);
}

export default function NoteEditor({ note, onUpdate }: NoteEditorProps) {
  const titleRef = useRef<HTMLInputElement>(null);
  const contentRef = useRef<HTMLTextAreaElement>(null);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (titleRef.current) titleRef.current.value = note.title;
    if (contentRef.current) contentRef.current.value = note.content;
  }, [note.id]);

  const scheduleUpdate = useCallback(
    (changes: Partial<Note>) => {
      if (saveTimer.current) clearTimeout(saveTimer.current);
      saveTimer.current = setTimeout(() => {
        onUpdate(changes);
      }, 300);
    },
    [onUpdate]
  );

  const handleTitleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    scheduleUpdate({ title: e.target.value });
  };

  const handleContentChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const content = e.target.value;
    const tags = extractTagsFromContent(content);
    scheduleUpdate({ content, tags });
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    const textarea = e.currentTarget;

    // Tab inserts 2 spaces
    if (e.key === "Tab") {
      e.preventDefault();
      const start = textarea.selectionStart;
      const end = textarea.selectionEnd;
      const value = textarea.value;
      textarea.value = value.slice(0, start) + "  " + value.slice(end);
      textarea.selectionStart = textarea.selectionEnd = start + 2;
      handleContentChange({ currentTarget: textarea } as React.ChangeEvent<HTMLTextAreaElement>);
      return;
    }

    // Auto-close brackets and markdown syntax
    const pairs: Record<string, string> = {
      "[": "]",
      "(": ")",
      "{": "}",
      "`": "`",
      '"': '"',
      "'": "'",
    };

    if (pairs[e.key] && !e.ctrlKey && !e.metaKey) {
      const start = textarea.selectionStart;
      const end = textarea.selectionEnd;
      // Only auto-close if nothing selected and next char is not the closing char
      if (start === end) {
        const nextChar = textarea.value[start];
        if (nextChar !== pairs[e.key]) {
          e.preventDefault();
          const value = textarea.value;
          textarea.value = value.slice(0, start) + e.key + pairs[e.key] + value.slice(end);
          textarea.selectionStart = textarea.selectionEnd = start + 1;
          handleContentChange({ currentTarget: textarea } as React.ChangeEvent<HTMLTextAreaElement>);
        }
      }
    }

    // Bold: Ctrl+B -> wrap selection with **
    if ((e.ctrlKey || e.metaKey) && e.key === "b") {
      e.preventDefault();
      wrapSelection(textarea, "**", "**");
      return;
    }

    // Italic: Ctrl+I -> wrap selection with *
    if ((e.ctrlKey || e.metaKey) && e.key === "i") {
      e.preventDefault();
      wrapSelection(textarea, "*", "*");
      return;
    }
  };

  const wrapSelection = (
    textarea: HTMLTextAreaElement,
    before: string,
    after: string
  ) => {
    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    const selected = textarea.value.slice(start, end);
    const value = textarea.value;
    textarea.value =
      value.slice(0, start) + before + selected + after + value.slice(end);
    textarea.selectionStart = start + before.length;
    textarea.selectionEnd = end + before.length;
    handleContentChange({ currentTarget: textarea } as React.ChangeEvent<HTMLTextAreaElement>);
  };

  return (
    <div className="editor-pane">
      <input
        ref={titleRef}
        className="editor-title"
        defaultValue={note.title}
        onChange={handleTitleChange}
        placeholder="Note title…"
        spellCheck
      />
      <textarea
        ref={contentRef}
        className="editor-content"
        defaultValue={note.content}
        onChange={handleContentChange}
        onKeyDown={handleKeyDown}
        placeholder="Start writing… Use [[Note Title]] to link notes, #tag to add tags"
        spellCheck
        autoComplete="off"
        autoCorrect="off"
      />
    </div>
  );
}
