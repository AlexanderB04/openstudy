export type NoteTarget = {
  path: string;
  title: string;
  context: string;
};

/** Builds a relative Markdown link from one note to another. */
export function relativeNoteLink(fromPath: string, toPath: string): string {
  const from = fromPath.split("/").filter(Boolean);
  const to = toPath.split("/").filter(Boolean);

  from.pop();
  const file = to.pop() ?? "";

  let common = 0;
  while (common < from.length && common < to.length && from[common] === to[common]) {
    common += 1;
  }

  return [
    ...Array.from({ length: from.length - common }, () => ".."),
    ...to.slice(common),
    file,
  ].join("/");
}

/** Resolves a Markdown link to a workspace-relative note path. */
export function resolveNoteLink(fromPath: string, href: string): string | null {
  if (!href || /^(https?:|mailto:|#|data:)/i.test(href)) {
    return null;
  }

  let clean: string;
  try {
    clean = decodeURI(href.split("#")[0]);
  } catch {
    clean = href.split("#")[0];
  }

  if (!clean.endsWith(".md")) {
    return null;
  }

  const stack = fromPath.split("/").slice(0, -1);
  for (const part of clean.split("/")) {
    if (part === "..") {
      stack.pop();
    } else if (part && part !== ".") {
      stack.push(part);
    }
  }

  return stack.join("/");
}
