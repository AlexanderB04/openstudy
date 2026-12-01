import { convertFileSrc } from "@tauri-apps/api/core";
import { open } from "@tauri-apps/plugin-dialog";
import {
  ChevronLeft,
  ChevronRight,
  Eraser,
  FileText,
  Highlighter,
  Loader2,
  PenLine,
  Trash2,
  Upload,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import * as pdfjs from "pdfjs-dist";
import workerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import type { PDFDocumentProxy } from "pdfjs-dist";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { useTranslation } from "react-i18next";
import {
  api,
  type AnnotationFile,
  type Highlight,
  type InkStroke,
  type PdfInfo,
  type PdfRect,
} from "../lib/api";

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

const COLORS = [
  { id: "yellow", value: "#f5cf4b" },
  { id: "green", value: "#6fce8f" },
  { id: "blue", value: "#6faef0" },
  { id: "pink", value: "#ee8fbe" },
];

type TextBox = {
  x: number;
  y: number;
  w: number;
  h: number;
  str: string;
};

type DragState = {
  startX: number;
  startY: number;
  currentX: number;
  currentY: number;
};

type PdfPanelProps = {
  notePath: string;
  onClose: () => void;
};

function colorValue(id: string): string {
  return COLORS.find((color) => color.id === id)?.value ?? COLORS[0].value;
}

function clamp(value: number): number {
  return Math.max(0, Math.min(1, value));
}

function normalizeDrag(drag: DragState): PdfRect {
  return {
    x: Math.min(drag.startX, drag.currentX),
    y: Math.min(drag.startY, drag.currentY),
    w: Math.abs(drag.currentX - drag.startX),
    h: Math.abs(drag.currentY - drag.startY),
  };
}

export function PdfPanel({ notePath, onClose }: PdfPanelProps) {
  const { t } = useTranslation();

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const overlayRef = useRef<HTMLDivElement | null>(null);
  const textRef = useRef<TextBox[]>([]);
  const annotationsRef = useRef<AnnotationFile | null>(null);
  const loadTaskRef = useRef<ReturnType<typeof pdfjs.getDocument> | null>(null);

  const [info, setInfo] = useState<PdfInfo | null>(null);
  const [doc, setDoc] = useState<PDFDocumentProxy | null>(null);
  const [annotations, setAnnotations] = useState<AnnotationFile | null>(null);
  const [page, setPage] = useState(1);
  const [pageCount, setPageCount] = useState(0);
  const [scale, setScale] = useState(1.1);
  const [pageSize, setPageSize] = useState({ width: 0, height: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [color, setColor] = useState("yellow");
  const [tool, setTool] = useState<"highlight" | "pen" | "eraser">("highlight");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [drag, setDrag] = useState<DragState | null>(null);
  const [drawing, setDrawing] = useState<InkStroke | null>(null);

  useEffect(() => {
    annotationsRef.current = annotations;
  }, [annotations]);

  const persist = useCallback(
    async (next: AnnotationFile) => {
      setSaving(true);
      setSaveError(null);
      try {
        await api.saveAnnotations({
          notePath,
          pageCount: next.pageCount,
          highlights: next.highlights,
          ink: next.ink,
        });
      } catch (cause) {
        setSaveError(String(cause));
      } finally {
        setSaving(false);
      }
    },
    [notePath],
  );

  useEffect(() => {
    let active = true;
    let task: ReturnType<typeof pdfjs.getDocument> | null = null;

    void (async () => {
      setLoading(true);
      setError(null);
      try {
        const [pdfInfo, file] = await Promise.all([
          api.pdfInfo(notePath),
          api.readAnnotations(notePath),
        ]);
        if (!active) return;

        setInfo(pdfInfo);
        setAnnotations(file);
        setPageCount(file.pageCount);

        if (!pdfInfo) {
          setLoading(false);
          return;
        }

        task = pdfjs.getDocument({
          url: convertFileSrc(pdfInfo.absolutePath),
        });
        loadTaskRef.current = task;
        const document = await task.promise;
        if (!active) {
          return;
        }

        setDoc(document);
        setPageCount(document.numPages);
        setPage(Math.min(Math.max(file.pageCount || 1, 1), document.numPages));

        if (file.pageCount !== document.numPages) {
          const next = { ...file, pageCount: document.numPages };
          setAnnotations(next);
          void persist(next);
        }
      } catch (cause) {
        if (active) setError(String(cause));
      } finally {
        if (active) setLoading(false);
      }
    })();

    return () => {
      active = false;
      void task?.destroy();
    };
  }, [notePath, persist]);

  useEffect(() => {
    if (!doc) return;

    let active = true;
    let renderTask: { cancel: () => void; promise: Promise<void> } | null = null;

    void (async () => {
      try {
        const pdfPage = await doc.getPage(page);
        if (!active) return;

        const viewport = pdfPage.getViewport({ scale });
        const canvas = canvasRef.current;
        if (!canvas) return;

        const ratio = window.devicePixelRatio || 1;
        canvas.width = Math.floor(viewport.width * ratio);
        canvas.height = Math.floor(viewport.height * ratio);
        canvas.style.width = `${viewport.width}px`;
        canvas.style.height = `${viewport.height}px`;

        const context = canvas.getContext("2d");
        if (!context) return;
        context.setTransform(ratio, 0, 0, ratio, 0, 0);

        setPageSize({ width: viewport.width, height: viewport.height });

        renderTask = pdfPage.render({
          canvas,
          canvasContext: context,
          viewport,
        });
        await renderTask.promise;
        if (!active) return;

        const content = await pdfPage.getTextContent();
        const boxes: TextBox[] = [];

        for (const item of content.items) {
          if (!("str" in item) || !item.str.trim()) continue;
          const transform = pdfjs.Util.transform(viewport.transform, item.transform);
          const width = item.width * scale;
          const height = item.height * scale;
          boxes.push({
            x: transform[4] / viewport.width,
            y: (transform[5] - height) / viewport.height,
            w: width / viewport.width,
            h: height / viewport.height,
            str: item.str,
          });
        }

        textRef.current = boxes;
      } catch (cause) {
        if (active && !String(cause).includes("RenderingCancelled")) {
          setError(String(cause));
        }
      }
    })();

    return () => {
      active = false;
      renderTask?.cancel();
    };
  }, [doc, page, scale]);

  function commit(next: Highlight[]) {
    const current = annotationsRef.current;
    if (!current) return;
    const updated = { ...current, highlights: next };
    setAnnotations(updated);
    annotationsRef.current = updated;
    void persist(updated);
  }

  function commitInk(next: InkStroke[]) {
    const current = annotationsRef.current;
    if (!current) return;
    const updated = { ...current, ink: next };
    setAnnotations(updated);
    annotationsRef.current = updated;
    void persist(updated);
  }

  function eraseAt(point: { x: number; y: number }) {
    const current = annotationsRef.current;
    if (!current) return;

    const remaining = current.ink.filter(
      (stroke) =>
        stroke.page !== page ||
        !stroke.points.some(
          (value) =>
            Math.hypot(value.x - point.x, value.y - point.y) < 0.025,
        ),
    );

    if (remaining.length !== current.ink.length) {
      commitInk(remaining);
    }
  }

  function extractText(rect: PdfRect): string {
    const matches = textRef.current.filter((box) => {
      const overlapX =
        Math.min(rect.x + rect.w, box.x + box.w) - Math.max(rect.x, box.x);
      const overlapY =
        Math.min(rect.y + rect.h, box.y + box.h) - Math.max(rect.y, box.y);
      if (overlapX <= 0 || overlapY <= 0) return false;
      const area = box.w * box.h;
      return area > 0 && (overlapX * overlapY) / area >= 0.35;
    });

    return matches
      .sort((left, right) => left.y - right.y || left.x - right.x)
      .map((box) => box.str)
      .join(" ")
      .replace(/\s+/g, " ")
      .trim();
  }

  function position(event: ReactPointerEvent<HTMLDivElement>) {
    const bounds = overlayRef.current?.getBoundingClientRect();
    if (!bounds) return { x: 0, y: 0 };
    return {
      x: clamp((event.clientX - bounds.left) / bounds.width),
      y: clamp((event.clientY - bounds.top) / bounds.height),
    };
  }

  function handlePointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    if (event.button !== 0) return;
    const point = position(event);

    if (tool === "pen") {
      event.currentTarget.setPointerCapture(event.pointerId);
      setDrawing({
        id: crypto.randomUUID(),
        page,
        color,
        width: 3,
        points: [point],
      });
      return;
    }

    if (tool === "eraser") {
      eraseAt(point);
      return;
    }

    event.currentTarget.setPointerCapture(event.pointerId);
    setDrag({
      startX: point.x,
      startY: point.y,
      currentX: point.x,
      currentY: point.y,
    });
  }

  function handlePointerMove(event: ReactPointerEvent<HTMLDivElement>) {
    const point = position(event);

    if (drawing) {
      setDrawing({ ...drawing, points: [...drawing.points, point] });
      return;
    }

    if (!drag) return;
    setDrag({ ...drag, currentX: point.x, currentY: point.y });
  }

  function handlePointerUp(event: ReactPointerEvent<HTMLDivElement>) {
    if (drawing) {
      const point = position(event);
      const stroke: InkStroke = {
        ...drawing,
        points: [...drawing.points, point],
      };
      setDrawing(null);

      if (stroke.points.length >= 2 && annotationsRef.current) {
        commitInk([...annotationsRef.current.ink, stroke]);
      }
      return;
    }

    if (!drag) return;
    const point = position(event);
    const finished = { ...drag, currentX: point.x, currentY: point.y };
    setDrag(null);

    const rect = normalizeDrag(finished);
    const current = annotationsRef.current;
    if (!current) return;

    if (rect.w * rect.h < 0.0004) {
      const hit = [...current.highlights]
        .reverse()
        .find(
          (highlight) =>
            highlight.page === page &&
            highlight.rects.some(
              (item) =>
                point.x >= item.x &&
                point.x <= item.x + item.w &&
                point.y >= item.y &&
                point.y <= item.y + item.h,
            ),
        );
      setSelectedId(hit?.id ?? null);
      return;
    }

    const now = new Date().toISOString();
    const highlight: Highlight = {
      id: crypto.randomUUID(),
      page,
      rects: [rect],
      color,
      text: extractText(rect),
      comment: "",
      created: now,
      updated: now,
    };

    setSelectedId(highlight.id);
    commit([...current.highlights, highlight]);
  }

  function updateHighlight(id: string, patch: Partial<Highlight>) {
    const current = annotationsRef.current;
    if (!current) return;
    const next = current.highlights.map((highlight) =>
      highlight.id === id
        ? { ...highlight, ...patch, updated: new Date().toISOString() }
        : highlight,
    );
    setAnnotations({ ...current, highlights: next });
    annotationsRef.current = { ...current, highlights: next };
  }

  function deleteHighlight(id: string) {
    const current = annotationsRef.current;
    if (!current) return;
    setSelectedId(null);
    commit(current.highlights.filter((highlight) => highlight.id !== id));
  }

  async function importPdf() {
    setImporting(true);
    setError(null);
    try {
      const selected = await open({
        multiple: false,
        filters: [{ name: "PDF", extensions: ["pdf"] }],
      });

      if (typeof selected !== "string") {
        return;
      }

      const imported = await api.importPdf(notePath, selected);
      setInfo(imported);

      if (loadTaskRef.current) {
        void loadTaskRef.current.destroy();
      }
      const task = pdfjs.getDocument({
        url: convertFileSrc(imported.absolutePath),
      });
      loadTaskRef.current = task;
      const document = await task.promise;
      setDoc(document);
      setPageCount(document.numPages);
      setPage(1);

      const current = annotationsRef.current;
      if (current) {
        const next = { ...current, pageCount: document.numPages };
        setAnnotations(next);
        void persist(next);
      }
    } catch (cause) {
      setError(String(cause));
    } finally {
      setImporting(false);
    }
  }

  const pageHighlights =
    annotations?.highlights.filter((highlight) => highlight.page === page) ?? [];
  const allHighlights = [...(annotations?.highlights ?? [])].sort(
    (left, right) => left.page - right.page || left.rects[0].y - right.rects[0].y,
  );

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-bg">
      <header className="flex h-14 shrink-0 items-center gap-3 border-b border-line bg-surface px-4">
        <FileText size={17} className="shrink-0 text-accent" />
        <div className="min-w-0">
          <div className="truncate text-[13px] font-medium">
            {info?.name ?? t("pdf.title")}
          </div>
          <div className="truncate text-[10.5px] text-muted">
            {info ? `${(info.size / 1024 / 1024).toFixed(2)} MB` : t("pdf.noFile")}
          </div>
        </div>

        <div className="ml-2 flex items-center gap-0.5 rounded-lg border border-line bg-elevated p-0.5">
          {[
            { id: "highlight", icon: Highlighter, label: t("pdf.tools.highlight") },
            { id: "pen", icon: PenLine, label: t("pdf.tools.pen") },
            { id: "eraser", icon: Eraser, label: t("pdf.tools.eraser") },
          ].map((entry) => {
            const Icon = entry.icon;
            return (
              <button
                key={entry.id}
                type="button"
                title={entry.label}
                aria-label={entry.label}
                aria-pressed={tool === entry.id}
                onClick={() => setTool(entry.id as "highlight" | "pen" | "eraser")}
                className={`flex h-7 w-7 items-center justify-center rounded-md transition-colors ${
                  tool === entry.id
                    ? "bg-surface text-accent shadow-sm ring-1 ring-line"
                    : "text-muted hover:text-ink"
                }`}
              >
                <Icon size={14} />
              </button>
            );
          })}
        </div>

        <div className="ml-1 flex items-center gap-1">
          {COLORS.map((entry) => (
            <button
              key={entry.id}
              type="button"
              title={t(`pdf.color.${entry.id}`)}
              aria-label={t(`pdf.color.${entry.id}`)}
              aria-pressed={color === entry.id}
              onClick={() => setColor(entry.id)}
              className={`h-5 w-5 rounded-full border-2 transition-transform hover:scale-110 ${
                color === entry.id ? "border-ink" : "border-transparent"
              }`}
              style={{ backgroundColor: entry.value }}
            />
          ))}
        </div>

        <div className="ml-auto flex items-center gap-1">
          <button
            type="button"
            onClick={() => setScale((value) => Math.max(0.6, value - 0.15))}
            aria-label={t("pdf.zoomOut")}
            className="flex h-8 w-8 items-center justify-center rounded-md text-muted hover:bg-elevated hover:text-ink"
          >
            <ZoomOut size={15} />
          </button>
          <span className="w-11 text-center font-mono text-[11px] text-muted">
            {Math.round(scale * 100)}%
          </span>
          <button
            type="button"
            onClick={() => setScale((value) => Math.min(2.6, value + 0.15))}
            aria-label={t("pdf.zoomIn")}
            className="flex h-8 w-8 items-center justify-center rounded-md text-muted hover:bg-elevated hover:text-ink"
          >
            <ZoomIn size={15} />
          </button>

          <button
            type="button"
            onClick={() => void importPdf()}
            disabled={importing}
            className="ml-2 inline-flex items-center gap-1.5 rounded-lg border border-line bg-elevated px-2.5 py-1.5 text-[11.5px] font-medium hover:border-accent/40 disabled:opacity-50"
          >
            {importing ? (
              <Loader2 size={13} className="animate-spin" />
            ) : (
              <Upload size={13} />
            )}
            {info ? t("pdf.replace") : t("pdf.import")}
          </button>

          <button
            type="button"
            onClick={onClose}
            aria-label={t("actions.close")}
            className="ml-1 flex h-8 w-8 items-center justify-center rounded-md text-muted hover:bg-elevated hover:text-ink"
          >
            <X size={17} />
          </button>
        </div>
      </header>

      {error && (
        <div className="border-b border-warn/30 bg-warn/10 px-4 py-2 text-[12px] text-warn">
          {error}
        </div>
      )}

      <div className="flex min-h-0 flex-1">
        <main className="min-w-0 flex-1 overflow-auto bg-[#4b4f52]">
          {loading ? (
            <div className="flex h-full items-center justify-center text-white/70">
              <Loader2 size={22} className="animate-spin" />
            </div>
          ) : !info ? (
            <div className="flex h-full items-center justify-center p-6">
              <div className="max-w-sm rounded-2xl bg-surface p-7 text-center shadow-xl">
                <Highlighter size={26} className="mx-auto text-accent" />
                <h2 className="mt-3 text-[15px] font-semibold">
                  {t("pdf.emptyTitle")}
                </h2>
                <p className="mt-1.5 text-[12.5px] leading-relaxed text-muted">
                  {t("pdf.emptyBody")}
                </p>
                <button
                  type="button"
                  onClick={() => void importPdf()}
                  disabled={importing}
                  className="mt-4 inline-flex items-center gap-2 rounded-lg bg-accent px-4 py-2 text-[13px] font-medium text-accent-ink hover:opacity-90 disabled:opacity-50"
                >
                  <Upload size={14} />
                  {t("pdf.import")}
                </button>
              </div>
            </div>
          ) : (
            <div className="flex min-h-full w-max min-w-full justify-center p-6">
              <div
                className="relative h-fit bg-white shadow-2xl"
                style={{ width: pageSize.width, height: pageSize.height }}
              >
                <canvas ref={canvasRef} className="block" />

                <svg
                  className="pointer-events-none absolute inset-0 h-full w-full"
                  viewBox="0 0 1 1"
                  preserveAspectRatio="none"
                >
                  {(annotations?.ink ?? [])
                    .filter((stroke) => stroke.page === page)
                    .map((stroke) => (
                      <polyline
                        key={stroke.id}
                        points={stroke.points
                          .map((point) => `${point.x},${point.y}`)
                          .join(" ")}
                        fill="none"
                        stroke={colorValue(stroke.color)}
                        strokeWidth={stroke.width}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        vectorEffect="non-scaling-stroke"
                        opacity={0.92}
                      />
                    ))}
                  {drawing && drawing.page === page && (
                    <polyline
                      points={drawing.points
                        .map((point) => `${point.x},${point.y}`)
                        .join(" ")}
                      fill="none"
                      stroke={colorValue(drawing.color)}
                      strokeWidth={drawing.width}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      vectorEffect="non-scaling-stroke"
                    />
                  )}
                </svg>

                <div className="pointer-events-none absolute inset-0">
                  {pageHighlights.flatMap((highlight) =>
                    highlight.rects.map((rect, index) => (
                      <div
                        key={`${highlight.id}-${index}`}
                        className={`absolute rounded-[2px] transition-shadow ${
                          selectedId === highlight.id
                            ? "ring-2 ring-ink/70"
                            : ""
                        }`}
                        style={{
                          left: `${rect.x * 100}%`,
                          top: `${rect.y * 100}%`,
                          width: `${rect.w * 100}%`,
                          height: `${rect.h * 100}%`,
                          backgroundColor: colorValue(highlight.color),
                          opacity: 0.45,
                        }}
                      />
                    )),
                  )}
                </div>

                <div
                  ref={overlayRef}
                  className={`absolute inset-0 touch-none select-none ${
                    tool === "highlight" ? "cursor-crosshair" : "cursor-cell"
                  }`}
                  onPointerDown={handlePointerDown}
                  onPointerMove={handlePointerMove}
                  onPointerUp={handlePointerUp}
                  onPointerCancel={() => {
                    setDrag(null);
                    setDrawing(null);
                  }}
                >
                  {drag && (
                    <div
                      className="absolute border-2 border-dashed border-accent bg-accent/15"
                      style={{
                        left: `${normalizeDrag(drag).x * 100}%`,
                        top: `${normalizeDrag(drag).y * 100}%`,
                        width: `${normalizeDrag(drag).w * 100}%`,
                        height: `${normalizeDrag(drag).h * 100}%`,
                      }}
                    />
                  )}
                </div>
              </div>
            </div>
          )}
        </main>

        <aside className="flex w-[300px] shrink-0 flex-col border-l border-line bg-surface">
          <div className="flex items-center justify-between border-b border-line px-4 py-3">
            <span className="text-[10.5px] font-semibold uppercase tracking-[0.08em] text-muted">
              {t("pdf.highlights")}
            </span>
            <span className="text-[10.5px] text-muted">
              {saving ? t("pdf.saving") : t("pdf.saved")}
            </span>
          </div>

          <div className="flex items-center justify-between border-b border-line px-4 py-2">
            <button
              type="button"
              onClick={() => setPage((value) => Math.max(1, value - 1))}
              disabled={page <= 1}
              className="flex h-7 w-7 items-center justify-center rounded-md text-muted hover:bg-elevated disabled:opacity-30"
              aria-label={t("pdf.previousPage")}
            >
              <ChevronLeft size={15} />
            </button>
            <span className="font-mono text-[11.5px] text-muted">
              {t("pdf.pageOf", { page, count: pageCount })}
            </span>
            <button
              type="button"
              onClick={() => setPage((value) => Math.min(pageCount, value + 1))}
              disabled={page >= pageCount}
              className="flex h-7 w-7 items-center justify-center rounded-md text-muted hover:bg-elevated disabled:opacity-30"
              aria-label={t("pdf.nextPage")}
            >
              <ChevronRight size={15} />
            </button>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto p-3">
            {saveError && (
              <p className="mb-2 rounded-lg border border-warn/30 bg-warn/10 px-2 py-1.5 text-[11px] text-warn">
                {saveError}
              </p>
            )}

            <p className="mb-3 rounded-lg bg-elevated px-2.5 py-2 text-[11px] leading-relaxed text-muted">
              {tool === "highlight"
                ? t("pdf.dragHint")
                : tool === "pen"
                  ? t("pdf.penHint")
                  : t("pdf.eraserHint")}
            </p>

            {allHighlights.length === 0 ? (
              <p className="px-1 py-4 text-center text-[11.5px] text-muted">
                {t("pdf.noHighlights")}
              </p>
            ) : (
              <ul className="space-y-2">
                {allHighlights.map((highlight) => (
                  <li key={highlight.id}>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedId(highlight.id);
                        setPage(highlight.page);
                      }}
                      className={`w-full rounded-lg border px-2.5 py-2 text-left transition-colors ${
                        selectedId === highlight.id
                          ? "border-accent/50 bg-accent-soft"
                          : "border-line hover:bg-elevated"
                      }`}
                    >
                      <span className="flex items-center gap-1.5">
                        <span
                          className="h-2 w-2 rounded-full"
                          style={{ backgroundColor: colorValue(highlight.color) }}
                        />
                        <span className="text-[10px] text-muted">
                          {t("pdf.pageShort", { page: highlight.page })}
                        </span>
                      </span>
                      <span className="mt-1 block line-clamp-2 text-[11.5px] leading-relaxed">
                        {highlight.text || t("pdf.markedArea")}
                      </span>
                    </button>

                    {selectedId === highlight.id && (
                      <div className="mt-2 rounded-lg border border-line bg-elevated p-2.5">
                        <div className="mb-2 flex items-center gap-1">
                          {COLORS.map((entry) => (
                            <button
                              key={entry.id}
                              type="button"
                              onClick={() => {
                                updateHighlight(highlight.id, {
                                  color: entry.id,
                                });
                                if (annotationsRef.current) {
                                  void persist(annotationsRef.current);
                                }
                              }}
                              aria-label={t(`pdf.color.${entry.id}`)}
                              className={`h-4 w-4 rounded-full border ${
                                highlight.color === entry.id
                                  ? "border-ink"
                                  : "border-transparent"
                              }`}
                              style={{ backgroundColor: entry.value }}
                            />
                          ))}
                          <button
                            type="button"
                            onClick={() => deleteHighlight(highlight.id)}
                            aria-label={t("pdf.deleteHighlight")}
                            className="ml-auto flex h-6 w-6 items-center justify-center rounded-md text-muted hover:bg-warn/10 hover:text-warn"
                          >
                            <Trash2 size={12} />
                          </button>
                        </div>
                        <textarea
                          value={highlight.comment}
                          onChange={(event) =>
                            updateHighlight(highlight.id, {
                              comment: event.target.value,
                            })
                          }
                          onBlur={() => {
                            if (annotationsRef.current) {
                              void persist(annotationsRef.current);
                            }
                          }}
                          rows={3}
                          placeholder={t("pdf.commentPlaceholder")}
                          className="w-full resize-none rounded-md border border-line bg-surface px-2 py-1.5 text-[11.5px] outline-none focus:border-accent"
                        />
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
