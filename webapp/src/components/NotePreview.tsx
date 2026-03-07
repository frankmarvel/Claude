import { useEffect, useRef, useMemo } from "react";
import { marked, Renderer } from "marked";
import type { Note } from "../types";

interface NotePreviewProps {
  note: Note;
  onWikiLinkClick: (title: string) => void;
}

function buildRenderer(onWikiLinkClick: (title: string) => void): Renderer {
  const renderer = new Renderer();

  // Override link rendering to handle wiki-link class
  const originalLink = renderer.link.bind(renderer);
  renderer.link = (href, title, text) => {
    if (href?.startsWith("wiki:")) {
      const noteTitle = decodeURIComponent(href.slice(5));
      return `<a href="#" class="wiki-link" data-title="${noteTitle}">${text}</a>`;
    }
    const result = originalLink(href, title, text);
    // Open external links in new tab
    return result.replace("<a ", '<a target="_blank" rel="noopener noreferrer" ');
  };

  return renderer;
}

function preprocessWikiLinks(content: string): string {
  // Convert [[Note Title]] to markdown link with wiki: prefix
  return content.replace(/\[\[([^\]]+)\]\]/g, (_, title) => {
    const encoded = encodeURIComponent(title);
    return `[${title}](wiki:${encoded})`;
  });
}

function parseMarkdown(content: string, renderer: Renderer): string {
  const processed = preprocessWikiLinks(content);
  const result = marked(processed, { renderer, async: false });
  return typeof result === "string" ? result : "";
}

export default function NotePreview({ note, onWikiLinkClick }: NotePreviewProps) {
  const containerRef = useRef<HTMLDivElement>(null);

  const renderer = useMemo(
    () => buildRenderer(onWikiLinkClick),
    [onWikiLinkClick]
  );

  const html = useMemo(
    () => parseMarkdown(note.content, renderer),
    [note.content, renderer]
  );

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const handleClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      const link = target.closest("a.wiki-link") as HTMLAnchorElement | null;
      if (link) {
        e.preventDefault();
        const title = link.dataset.title;
        if (title) onWikiLinkClick(title);
      }
    };

    container.addEventListener("click", handleClick);
    return () => container.removeEventListener("click", handleClick);
  }, [onWikiLinkClick]);

  return (
    <div className="preview-pane">
      <div className="preview-title">{note.title || "Untitled"}</div>
      <div
        ref={containerRef}
        className="preview-content markdown-body"
        dangerouslySetInnerHTML={{ __html: html }}
      />
      {note.tags.length > 0 && (
        <div className="preview-tags">
          {note.tags.map((tag) => (
            <span key={tag} className="preview-tag">
              #{tag}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
