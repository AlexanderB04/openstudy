import { Markdown } from "@tiptap/markdown";
import { Mathematics } from "@tiptap/extension-mathematics";
import Placeholder from "@tiptap/extension-placeholder";
import TaskItem from "@tiptap/extension-task-item";
import TaskList from "@tiptap/extension-task-list";
import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { listen } from "@tauri-apps/api/event";
import { openUrl } from "@tauri-apps/plugin-opener";
import {
  AlertTriangle,
  ArrowLeft,
  Bold,
  Check,
  ChevronRight,
  Code2,
  Heading1,
  Heading2,
  Italic,
  Link2,
  List,
  ListChecks,
  ListOrdered,
  Loader2,
  Quote,
  Redo2,
  Sigma,
  Strikethrough,
  Tag,
  Undo2,
} from "lucide-react";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useTranslation } from "react-i18next";
import { api, type Note, type NoteRef, type SaveOutcome } from "../lib/api";
import { relativeNoteLink, resolveNoteLink, type NoteTarget } from "../lib/links";
import { LinkDialog } from "./LinkDialog";
import { MathDialog, type MathMode } from "./MathDialog";
import "katex/dist/katex.min.css";

type SaveStatus = "saved" | "dirty" | "saving" | "conflict";

type NoteEditorProps = {
  note: Note;
  notes: NoteTarget[];
  semesterTitle?: string;
  courseTitle?: string;
  notebookTitle?: string;
  onBack: () => void;
  onSave: (args: Parameters<typeof api.saveNote>[0]) => Promise<SaveOutcome>;
  onOpenNote: (path: string) => void;
};

function countWords(text: string): number {
  return text.trim() ? text.trim().split(/\s+/).length : 0;
}

function splitTags(value: string): string[] {
  return Array.from(
    new Set(
      value
        .split(",")
        .map((tag) => tag.trim())
        .filter(Boolean),
    ),
  );
}

function ToolbarButton({
  active = false,
  label,
  onClick,
  children,
}: {
  active?: boolean;
  label: string;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={active}
      onMouseDown={(event) => event.preventDefault()}
      onClick={onClick}
      className={`flex h-7 w-7 items-center justify-center rounded-md transition-colors ${
        active ? "bg-accent-soft text-accent" : "text-muted hover:bg-elevated hover:text-ink"
      }`}
    >
      {children}
    </button>
  );
}

export function NoteEditor({
  note,
  notes,
  semesterTitle,
  courseTitle,
  notebookTitle,
  onBack,
  onSave,
  onOpenNote,
}: NoteEditorProps) {
  const { t } = useTranslation();

  const [title, setTitle] = useState(note.meta.title);
  const [tags, setTags] = useState(note.meta.tags.join(", "));
  const [status, setStatus] = useState<SaveStatus>("saved");
  const [error, setError] = useState<string | null>(null);
  const [stats, setStats] = useState(() => ({
    words: countWords(note.body),
    characters: note.body.length,
  }));
  const [, setToolbarTick] = useState(0);
  const [mathDialog, setMathDialog] = useState<{
    mode: MathMode;
    latex: string;
    pos: number | null;
  } | null>(null);
  const [linkOpen, setLinkOpen] = useState(false);
  const [backlinks, setBacklinks] = useState<NoteRef[]>([]);

  const openNoteRef = useRef(onOpenNote);
  useEffect(() => {
    openNoteRef.current = onOpenNote;
  });

  const refreshBacklinks = useCallback(() => {
    void api
      .backlinks(note.path)
      .then(setBacklinks)
      .catch(() => setBacklinks([]));
  }, [note.path]);

  useEffect(() => {
    refreshBacklinks();
  }, [refreshBacklinks]);

  const latest = useRef({
    title: note.meta.title,
    tags: note.meta.tags.join(", "),
    body: note.body,
  });
  const updatedRef = useRef(note.meta.updated);
  const revisionRef = useRef(0);
  const dirtyRef = useRef(false);
  const savingRef = useRef(false);
  const timerRef = useRef<number | null>(null);
  const saveRef = useRef<() => Promise<void>>(async () => {});
  const requestSaveRef = useRef<() => void>(() => {});

  const editor = useEditor(
    {
      extensions: [
        StarterKit,
        TaskList,
        TaskItem.configure({ nested: true }),
        Placeholder.configure({ placeholder: t("editor.bodyPlaceholder") }),
        Mathematics.configure({
          katexOptions: { throwOnError: false },
          inlineOptions: {
            onClick: (node, pos) =>
              setMathDialog({
                mode: "inline",
                latex: String(node.attrs.latex ?? ""),
                pos,
              }),
          },
          blockOptions: {
            onClick: (node, pos) =>
              setMathDialog({
                mode: "block",
                latex: String(node.attrs.latex ?? ""),
                pos,
              }),
          },
        }),
        Markdown,
      ],
      content: note.body,
      contentType: "markdown",
      editorProps: {
        attributes: {
          class: "os-editor focus:outline-none",
          spellcheck: "true",
        },
        handleClick: (_view, _position, event) => {
          const anchor = (event.target as HTMLElement | null)?.closest("a");
          if (!anchor) {
            return false;
          }

          const href = anchor.getAttribute("href");
          if (!href) {
            return false;
          }

          event.preventDefault();

          if (/^(https?:|mailto:)/i.test(href)) {
            void openUrl(href).catch(() =>
              window.open(href, "_blank", "noopener"),
            );
            return true;
          }

          const target = resolveNoteLink(note.path, href);
          if (target) {
            openNoteRef.current(target);
          }

          return true;
        },
      },
      onUpdate: ({ editor: instance }) => {
        const text = instance.getText();
        latest.current.body = instance.getMarkdown();
        setStats({ words: countWords(text), characters: text.length });
        requestSaveRef.current();
      },
      onSelectionUpdate: () => setToolbarTick((value) => value + 1),
    },
    [note.path],
  );

  const saveNow = useCallback(async () => {
    if (!dirtyRef.current || savingRef.current) {
      return;
    }

    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }

    const revision = revisionRef.current;
    savingRef.current = true;
    setStatus("saving");

    try {
      const outcome = await onSave({
        path: note.path,
        title: latest.current.title.trim() || t("editor.placeholderTitle"),
        body: latest.current.body,
        tags: splitTags(latest.current.tags),
        expectedUpdated: updatedRef.current,
      });

      if (outcome.conflict) {
        setStatus("conflict");
        return;
      }

      if (outcome.note) {
        updatedRef.current = outcome.note.meta.updated;
      }

      if (revisionRef.current === revision) {
        dirtyRef.current = false;
        setStatus("saved");
        setError(null);
        refreshBacklinks();
      } else {
        setStatus("dirty");
        requestSaveRef.current();
      }
    } catch (cause) {
      setError(String(cause));
      setStatus("dirty");
    } finally {
      savingRef.current = false;
    }
  }, [note.path, onSave, t, refreshBacklinks]);

  useEffect(() => {
    let unlisten: (() => void) | undefined;
    let active = true;

    void listen<{ paths: string[] }>("workspace-changed", (event) => {
      if (!event.payload.paths.includes(note.path)) {
        return;
      }

      void api
        .readNote(note.path)
        .then((fresh) => {
          const bodyChanged =
            fresh.body.trim() !== latest.current.body.trim();
          const titleChanged = fresh.meta.title !== latest.current.title;
          if (bodyChanged || titleChanged) {
            setStatus("conflict");
          }
        })
        .catch(() => {});
    })
      .then((fn) => {
        if (active) {
          unlisten = fn;
        } else {
          fn();
        }
      })
      .catch(() => {});

    return () => {
      active = false;
      unlisten?.();
    };
  }, [note.path]);

  useEffect(() => {
    saveRef.current = saveNow;
  }, [saveNow]);

  function requestSave() {
    revisionRef.current += 1;
    dirtyRef.current = true;
    setStatus("dirty");

    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
    }
    timerRef.current = window.setTimeout(() => {
      void saveRef.current();
    }, 800);
  }

  useEffect(() => {
    requestSaveRef.current = requestSave;
  });

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
      if (dirtyRef.current) {
        void saveRef.current();
      }
    };
  }, []);

  function handleTitle(value: string) {
    setTitle(value);
    latest.current.title = value;
    requestSave();
  }

  function handleTags(value: string) {
    setTags(value);
    latest.current.tags = value;
    requestSave();
  }

  function handleInsertLink(target: NoteTarget) {
    if (!editor) {
      return;
    }

    const href = relativeNoteLink(note.path, target.path);
    const { from, to } = editor.state.selection;

    if (from === to) {
      editor
        .chain()
        .focus()
        .insertContent({
          type: "text",
          text: target.title,
          marks: [{ type: "link", attrs: { href } }],
        })
        .run();
    } else {
      editor.chain().focus().extendMarkRange("link").setLink({ href }).run();
    }

    setLinkOpen(false);
  }

  function handleMathSave(latex: string, mode: MathMode) {    if (!editor || !mathDialog) {
      return;
    }

    const pos = mathDialog.pos;
    if (pos !== null) {
      if (mode === "inline") {
        editor.chain().focus().updateInlineMath({ latex, pos }).run();
      } else {
        editor.chain().focus().updateBlockMath({ latex, pos }).run();
      }
    } else if (mode === "inline") {
      editor.chain().focus().insertInlineMath({ latex }).run();
    } else {
      editor.chain().focus().insertBlockMath({ latex }).run();
    }

    setMathDialog(null);
  }

  function handleMathDelete() {
    if (!editor || !mathDialog || mathDialog.pos === null) {
      return;
    }

    if (mathDialog.mode === "inline") {
      editor.chain().focus().deleteInlineMath({ pos: mathDialog.pos }).run();
    } else {
      editor.chain().focus().deleteBlockMath({ pos: mathDialog.pos }).run();
    }

    setMathDialog(null);
  }

  async function handleReload() {    try {
      const fresh = await api.readNote(note.path);
      updatedRef.current = fresh.meta.updated;
      latest.current = {
        title: fresh.meta.title,
        tags: fresh.meta.tags.join(", "),
        body: fresh.body,
      };
      setTitle(fresh.meta.title);
      setTags(fresh.meta.tags.join(", "));
      setStats({
        words: countWords(fresh.body),
        characters: fresh.body.length,
      });
      dirtyRef.current = false;
      setStatus("saved");
      setError(null);
      editor?.commands.setContent(fresh.body, {
        contentType: "markdown",
        emitUpdate: false,
      });
    } catch (cause) {
      setError(String(cause));
    }
  }

  const statusMeta: Record<SaveStatus, { label: string; icon: ReactNode }> = {
    saved: {
      label: t("editor.saved"),
      icon: <Check size={12} className="text-accent" />,
    },
    saving: {
      label: t("editor.saving"),
      icon: <Loader2 size={12} className="animate-spin" />,
    },
    dirty: {
      label: t("editor.dirty"),
      icon: <span className="h-1.5 w-1.5 rounded-full bg-warn" />,
    },
    conflict: {
      label: t("editor.conflictStatus"),
      icon: <AlertTriangle size={12} className="text-warn" />,
    },
  };

  return (
    <div className="os-rise mx-auto max-w-3xl px-10 py-8">
      <div className="flex items-center justify-between gap-4">
        <div className="flex min-w-0 items-center gap-1.5 text-[11.5px] text-muted">
          <button
            type="button"
            onClick={onBack}
            aria-label={t("actions.back")}
            title={t("actions.back")}
            className="mr-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-md transition-colors hover:bg-elevated hover:text-ink"
          >
            <ArrowLeft size={14} />
          </button>
          {semesterTitle && (
            <>
              <span className="truncate">{semesterTitle}</span>
              <ChevronRight size={11} className="shrink-0 opacity-60" />
            </>
          )}
          {courseTitle && (
            <>
              <span className="truncate">{courseTitle}</span>
              <ChevronRight size={11} className="shrink-0 opacity-60" />
            </>
          )}
          {notebookTitle && (
            <>
              <span className="truncate">{notebookTitle}</span>
              <ChevronRight size={11} className="shrink-0 opacity-60" />
            </>
          )}
          <span className="truncate">{t("nav.notes")}</span>
        </div>

        <div className="flex shrink-0 items-center gap-1.5 text-[11px] text-muted">
          {statusMeta[status].icon}
          <span className="max-w-[220px] truncate">{statusMeta[status].label}</span>
        </div>
      </div>

      {status === "conflict" && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-warn/30 bg-warn/10 px-4 py-3">
          <div className="max-w-lg">
            <p className="text-[12.5px] font-medium text-warn">
              {t("editor.conflictTitle")}
            </p>
            <p className="mt-0.5 text-[11.5px] leading-relaxed text-muted">
              {t("editor.conflictBody")}
            </p>
          </div>
          <button
            type="button"
            onClick={() => void handleReload()}
            className="rounded-lg border border-line bg-surface px-3 py-1.5 text-[12px] font-medium transition-colors hover:bg-elevated"
          >
            {t("actions.reload")}
          </button>
        </div>
      )}

      {error && status !== "conflict" && (
        <p className="mt-4 rounded-xl border border-warn/30 bg-warn/10 px-4 py-2.5 text-[12px] text-warn">
          {error}
        </p>
      )}

      <input
        value={title}
        onChange={(event) => handleTitle(event.target.value)}
        placeholder={t("editor.placeholderTitle")}
        aria-label={t("create.name")}
        className="mt-6 w-full bg-transparent font-serif text-[32px] leading-tight tracking-[-0.02em] outline-none placeholder:text-muted"
      />

      <label className="mt-3 flex items-center gap-2 border-b border-line pb-3 text-[12px] text-muted">
        <Tag size={13} className="shrink-0" />
        <input
          value={tags}
          onChange={(event) => handleTags(event.target.value)}
          placeholder={t("editor.tagsPlaceholder")}
          aria-label={t("editor.tags")}
          className="min-w-0 flex-1 bg-transparent outline-none placeholder:text-muted"
        />
      </label>

      <div className="sticky top-0 z-10 -mx-1 mt-4 flex flex-wrap items-center gap-0.5 border-b border-line bg-bg/95 px-1 py-1.5 backdrop-blur-sm">
        <ToolbarButton
          label={t("editor.toolbar.bold")}
          active={editor?.isActive("bold")}
          onClick={() => editor?.chain().focus().toggleBold().run()}
        >
          <Bold size={14} />
        </ToolbarButton>
        <ToolbarButton
          label={t("editor.toolbar.italic")}
          active={editor?.isActive("italic")}
          onClick={() => editor?.chain().focus().toggleItalic().run()}
        >
          <Italic size={14} />
        </ToolbarButton>
        <ToolbarButton
          label={t("editor.toolbar.strike")}
          active={editor?.isActive("strike")}
          onClick={() => editor?.chain().focus().toggleStrike().run()}
        >
          <Strikethrough size={14} />
        </ToolbarButton>

        <span className="mx-1 h-4 w-px bg-line" />

        <ToolbarButton
          label={t("editor.toolbar.h1")}
          active={editor?.isActive("heading", { level: 1 })}
          onClick={() => editor?.chain().focus().toggleHeading({ level: 1 }).run()}
        >
          <Heading1 size={15} />
        </ToolbarButton>
        <ToolbarButton
          label={t("editor.toolbar.h2")}
          active={editor?.isActive("heading", { level: 2 })}
          onClick={() => editor?.chain().focus().toggleHeading({ level: 2 }).run()}
        >
          <Heading2 size={15} />
        </ToolbarButton>

        <span className="mx-1 h-4 w-px bg-line" />

        <ToolbarButton
          label={t("editor.toolbar.bullet")}
          active={editor?.isActive("bulletList")}
          onClick={() => editor?.chain().focus().toggleBulletList().run()}
        >
          <List size={15} />
        </ToolbarButton>
        <ToolbarButton
          label={t("editor.toolbar.ordered")}
          active={editor?.isActive("orderedList")}
          onClick={() => editor?.chain().focus().toggleOrderedList().run()}
        >
          <ListOrdered size={15} />
        </ToolbarButton>
        <ToolbarButton
          label={t("editor.toolbar.task")}
          active={editor?.isActive("taskList")}
          onClick={() => editor?.chain().focus().toggleTaskList().run()}
        >
          <ListChecks size={15} />
        </ToolbarButton>
        <ToolbarButton
          label={t("editor.toolbar.quote")}
          active={editor?.isActive("blockquote")}
          onClick={() => editor?.chain().focus().toggleBlockquote().run()}
        >
          <Quote size={14} />
        </ToolbarButton>
        <ToolbarButton
          label={t("editor.toolbar.code")}
          active={editor?.isActive("codeBlock")}
          onClick={() => editor?.chain().focus().toggleCodeBlock().run()}
        >
          <Code2 size={15} />
        </ToolbarButton>
        <ToolbarButton
          label={t("editor.toolbar.math")}
          onClick={() =>
            setMathDialog({ mode: "inline", latex: "", pos: null })
          }
        >
          <Sigma size={15} />
        </ToolbarButton>
        <ToolbarButton
          label={t("editor.toolbar.link")}
          active={editor?.isActive("link")}
          onClick={() => setLinkOpen(true)}
        >
          <Link2 size={14} />
        </ToolbarButton>

        <span className="mx-1 h-4 w-px bg-line" />

        <ToolbarButton
          label={t("editor.toolbar.undo")}
          onClick={() => editor?.chain().focus().undo().run()}
        >
          <Undo2 size={14} />
        </ToolbarButton>
        <ToolbarButton
          label={t("editor.toolbar.redo")}
          onClick={() => editor?.chain().focus().redo().run()}
        >
          <Redo2 size={14} />
        </ToolbarButton>
      </div>

      <div className="mt-5">
        <EditorContent editor={editor} />
      </div>

      {backlinks.length > 0 && (
        <div className="mt-8 rounded-xl border border-line bg-surface p-4">
          <h3 className="text-[10px] font-semibold uppercase tracking-[0.08em] text-muted">
            {t("editor.backlinks")}
          </h3>
          <ul className="mt-2 space-y-1">
            {backlinks.map((reference) => (
              <li key={reference.path}>
                <button
                  type="button"
                  onClick={() => onOpenNote(reference.path)}
                  className="text-left text-[12.5px] text-accent hover:underline"
                >
                  {reference.title}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="mt-8 flex items-center justify-between border-t border-line pt-3 text-[11px] text-muted">
        <span>
          {t("editor.words", { count: stats.words })} ·{" "}
          {t("editor.characters", { count: stats.characters })}
        </span>
        <span className="font-mono">{note.path}</span>
      </div>

      {linkOpen && (
        <LinkDialog
          notes={notes}
          onClose={() => setLinkOpen(false)}
          onSelect={handleInsertLink}
        />
      )}

      {mathDialog && (
        <MathDialog
          mode={mathDialog.mode}
          latex={mathDialog.latex}
          editing={mathDialog.pos !== null}
          onClose={() => setMathDialog(null)}
          onSave={handleMathSave}
          onDelete={mathDialog.pos !== null ? handleMathDelete : undefined}
        />
      )}
    </div>
  );
}
