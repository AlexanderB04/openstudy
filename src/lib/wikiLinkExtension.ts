import { Extension, InputRule } from "@tiptap/core";
import { relativeNoteLink, type NoteTarget } from "./links";

/**
 * Turns `[[Note title]]` into an internal link while typing, if the title is known.
 */
export function createWikiLinkExtension(
  getNotes: () => NoteTarget[],
  getPath: () => string,
) {
  return Extension.create({
    name: "wikiLink",
    addInputRules() {
      return [
        new InputRule({
          find: /\[\[([^\]\n|]+)(?:\|([^\]\n]+))?\]\]$/,
          handler: ({ state, range, match }) => {
            const title = match[1]?.trim();
            if (!title) return null;

            const target = getNotes().find(
              (note) => note.title.trim().toLowerCase() === title.toLowerCase(),
            );
            if (!target) return null;

            const label = (match[2] || match[1]).trim();
            const href = relativeNoteLink(getPath(), target.path);
            const link = state.schema.marks.link;

            state.tr.replaceWith(
              range.from,
              range.to,
              state.schema.text(label, [link.create({ href })]),
            );
          },
        }),
      ];
    },
  });
}
