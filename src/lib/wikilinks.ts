import { relativeNoteLink, type NoteTarget } from "./links";

const WIKILINK = /\[\[([^\]|\n]+)(?:\|([^\]\n]+))?\]\]/g;

/** Expands `[[Note title]]` into relative Markdown links where the title is known. */
export function expandWikilinks(
  markdown: string,
  fromPath: string,
  notes: NoteTarget[],
): string {
  const unescaped = markdown
    .replace(/\\\[\\\[/g, "[[")
    .replace(/\\\]\\\]/g, "]]");

  return unescaped.replace(WIKILINK, (full, rawTitle, rawLabel) => {
    const title = String(rawTitle).trim();
    if (!title) return full;

    const target = notes.find(
      (note) => note.title.trim().toLowerCase() === title.toLowerCase(),
    );
    if (!target) return full;

    const label = String(rawLabel ?? rawTitle).trim();
    return `[${label}](${relativeNoteLink(fromPath, target.path)})`;
  });
}
