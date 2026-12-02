import { convertFileSrc } from "@tauri-apps/api/core";
import { open, save } from "@tauri-apps/plugin-dialog";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import {
  ChevronLeft,
  ChevronRight,
  Download,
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
  type MouseEvent as ReactMouseEvent,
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

const COLOR_RGB: Record<string, [number, number, number]> = {
  yellow: [0.96, 0.81, 0.29],
  green: [0.44, 0.81, 0.56],
  blue: [0.44, 0.68, 0.94],
  pink: [0.93, 0.56, 0.75],
};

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

type PendingSelection = {
  rects: PdfRect[];
  text: string;
  x: number;
  y: number;
};

type PdfPanelProps = {
  notePath: string;
  onClose: () => void;
};

function colorValue(id: string): string {
  return COLORS.find((color) => color.id === id)?.value ?? COLORS[0].value;
}

function pdfText(value: string): string {
  return value
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/[^\x09\x0A\x0D\x20-\x7E\u00A0-\u00FF]/g, "?");
}

function wrapPdfText(
  text: string,
  font: { widthOfTextAtSize: (text: string, size: number) => number },
  size: number,
  maxWidth: number,
): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = "";

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (font.widthOfTextAtSize(candidate, size) <= maxWidth) {
      current = candidate;
      continue;
    }
    if (current) lines.push(current);
    if (font.widthOfTextAtSize(word, size) <= maxWidth) {
      current = word;
      continue;
    }

    let chunk = "";
    for (const character of word) {
      const next = chunk + character;
      if (font.widthOfTextAtSize(next, size) > maxWidth && chunk) {
        lines.push(chunk);
        chunk = character;
      } else {
        chunk = next;
      }
    }
    current = chunk;
  }

  if (current) lines.push(current);
  return lines;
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
  const textLayerRef = useRef<HTMLDivElement | null>(null);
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
  const [exporting, setExporting] = useState(false);
  const [exportMessage, setExportMessage] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [color, setColor] = useState("yellow");
  const [tool, setTool] = useState<"highlight" | "pen" | "eraser">("highlight");

  useEffect(() => {
    setPendingSelection(null);
  }, [page, tool]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [pendingSelection, setPendingSelection] =
    useState<PendingSelection | null>(null);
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
    let textLayer: pdfjs.TextLayer | null = null;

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

        const layer = textLayerRef.current;
        if (layer) {
          layer.replaceChildren();
          layer.style.setProperty("--total-scale-factor", String(scale));
          layer.style.setProperty("--scale-round-x", "1px");
          layer.style.setProperty("--scale-round-y", "1px");
          textLayer = new pdfjs.TextLayer({
            textContentSource: content,
            container: layer,
            viewport,
          });
          await textLayer.render();
        }
      } catch (cause) {
        if (active && !String(cause).includes("RenderingCancelled")) {
          setError(String(cause));
        }
      }
    })();

    return () => {
      active = false;
      renderTask?.cancel();
      textLayer?.cancel();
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

  function handleTextSelection(event: ReactMouseEvent<HTMLDivElement>) {
    const layer = textLayerRef.current;
    const bounds = overlayRef.current?.getBoundingClientRect();
    const current = annotationsRef.current;
    if (!layer || !bounds || !current) return;

    const point = {
      x: clamp((event.clientX - bounds.left) / bounds.width),
      y: clamp((event.clientY - bounds.top) / bounds.height),
    };
    const selection = window.getSelection();

    if (!selection || selection.isCollapsed || selection.rangeCount === 0) {
      const hit = [...current.highlights]
        .reverse()
        .find(
          (highlight) =>
            highlight.page === page &&
            highlight.rects.some(
              (rect) =>
                point.x >= rect.x &&
                point.x <= rect.x + rect.w &&
                point.y >= rect.y &&
                point.y <= rect.y + rect.h,
            ),
        );
      setSelectedId(hit?.id ?? null);
      setPendingSelection(null);
      return;
    }

    const range = selection.getRangeAt(0);
    if (!layer.contains(range.commonAncestorContainer)) return;

    const rects: PdfRect[] = [];
    for (const rect of Array.from(range.getClientRects())) {
      if (rect.width < 1 || rect.height < 1) continue;
      const x = clamp((rect.left - bounds.left) / bounds.width);
      const y = clamp((rect.top - bounds.top) / bounds.height);
      const w = Math.min(1 - x, rect.width / bounds.width);
      const h = Math.min(1 - y, rect.height / bounds.height);
      if (w > 0.001 && h > 0.001) rects.push({ x, y, w, h });
    }

    const text = selection.toString().replace(/\s+/g, " ").trim();
    if (rects.length === 0 || !text) return;

    setSelectedId(null);
    setPendingSelection({
      rects,
      text,
      x: rects[0].x + rects[0].w / 2,
      y: rects[0].y,
    });
  }

  function commitPendingSelection() {
    const current = annotationsRef.current;
    if (!pendingSelection || !current) return;

    const now = new Date().toISOString();
    const highlight: Highlight = {
      id: crypto.randomUUID(),
      page,
      rects: pendingSelection.rects,
      color,
      text: pendingSelection.text,
      comment: "",
      created: now,
      updated: now,
    };

    window.getSelection()?.removeAllRanges();
    setPendingSelection(null);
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

  async function exportAnnotatedPdf() {
    if (!info) return;
    setExporting(true);
    setError(null);
    setExportMessage(null);

    try {
      const target = await save({
        defaultPath: `${info.name.replace(/\.pdf$/i, "")}-annotiert.pdf`,
        filters: [{ name: "PDF", extensions: ["pdf"] }],
      });
      if (typeof target !== "string") return;

      const response = await fetch(convertFileSrc(info.absolutePath));
      const bytes = await response.arrayBuffer();
      const document = await PDFDocument.load(bytes);

      for (const highlight of annotationsRef.current?.highlights ?? []) {
        const index = highlight.page - 1;
        if (index < 0 || index >= document.getPageCount()) continue;

        const page = document.getPage(index);
        const { width, height } = page.getSize();
        const [red, green, blue] =
          COLOR_RGB[highlight.color] ?? COLOR_RGB.yellow;

        for (const rect of highlight.rects) {
          page.drawRectangle({
            x: rect.x * width,
            y: height - (rect.y + rect.h) * height,
            width: rect.w * width,
            height: rect.h * height,
            color: rgb(red, green, blue),
            opacity: 0.35,
          });
        }
      }

      for (const stroke of annotationsRef.current?.ink ?? []) {
        const index = stroke.page - 1;
        if (index < 0 || index >= document.getPageCount()) continue;
        if (stroke.points.length < 2) continue;

        const page = document.getPage(index);
        const { width, height } = page.getSize();
        const [red, green, blue] = COLOR_RGB[stroke.color] ?? COLOR_RGB.yellow;

        for (let step = 1; step < stroke.points.length; step += 1) {
          const start = stroke.points[step - 1];
          const end = stroke.points[step];
          page.drawLine({
            start: { x: start.x * width, y: height - start.y * height },
            end: { x: end.x * width, y: height - end.y * height },
            thickness: Math.max(0.6, stroke.width * 0.9),
            color: rgb(red, green, blue),
            opacity: 0.95,
          });
        }
      }

      const comments =
        annotationsRef.current?.highlights.filter(
          (highlight) => highlight.comment?.trim() && highlight.comment.trim().length > 0,
        ) ?? [];

      if (comments.length > 0) {
        const body = await document.embedFont(StandardFonts.Helvetica);
        const heading = await document.embedFont(StandardFonts.HelveticaBold);
        const byPage = new Map<number, Highlight[]>();

        for (const item of comments) {
          const list = byPage.get(item.page) ?? [];
          list.push(item);
          byPage.set(item.page, list);
        }

        for (const [pageNumber, items] of byPage) {
          let page = document.addPage([595.28, 841.89]);
          let y = 790;

          page.drawText(pdfText(`Kommentare zu Seite ${pageNumber}`), {
            x: 50,
            y,
            size: 14,
            font: heading,
            color: rgb(0.13, 0.13, 0.12),
          });
          y -= 28;

          for (const item of items) {
            const quote = pdfText(
              item.text.trim()
                ? `"${item.text.trim().slice(0, 160)}"`
                : "Markierung",
            );
            const quoteLines = wrapPdfText(quote, body, 9.5, 495);
            const commentLines = wrapPdfText(
              pdfText(item.comment.trim()),
              body,
              9.5,
              495,
            );

            if (y - (quoteLines.length + commentLines.length + 2) * 14 < 60) {
              page = document.addPage([595.28, 841.89]);
              y = 790;
            }

            for (const line of quoteLines) {
              page.drawText(line, {
                x: 50,
                y,
                size: 9.5,
                font: heading,
                color: rgb(0.28, 0.28, 0.26),
              });
              y -= 14;
            }
            y -= 2;
            for (const line of commentLines) {
              page.drawText(line, {
                x: 50,
                y,
                size: 9.5,
                font: body,
                color: rgb(0.13, 0.13, 0.12),
              });
              y -= 14;
            }
            y -= 14;
          }
        }
      }

      const output = await document.save();
      await api.saveExportBytes(target, Array.from(output));
      setExportMessage(t("pdf.exported"));
    } catch (cause) {
      setError(String(cause));
    } finally {
      setExporting(false);
    }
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
            onClick={() => void exportAnnotatedPdf()}
            disabled={!info || exporting}
            className="ml-2 inline-flex items-center gap-1.5 rounded-lg border border-line bg-elevated px-2.5 py-1.5 text-[11.5px] font-medium hover:border-accent/40 disabled:opacity-40"
          >
            {exporting ? (
              <Loader2 size={13} className="animate-spin" />
            ) : (
              <Download size={13} />
            )}
            {t("pdf.export")}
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

      {exportMessage && (
        <div className="border-b border-accent/30 bg-accent-soft px-4 py-2 text-[12px]">
          {exportMessage}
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

                <div
                  ref={textLayerRef}
                  onMouseUp={handleTextSelection}
                  className={`pdf-text-layer ${
                    tool === "highlight"
                      ? "cursor-text"
                      : "pointer-events-none select-none"
                  }`}
                />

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
                    tool === "highlight"
                      ? "pointer-events-none"
                      : "cursor-crosshair"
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

                {pendingSelection && (
                  <button
                    type="button"
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={commitPendingSelection}
                    style={{
                      left: `${pendingSelection.x * 100}%`,
                      top: `${pendingSelection.y * 100}%`,
                      transform:
                        pendingSelection.y > 0.08
                          ? "translate(-50%, calc(-100% - 8px))"
                          : "translate(-50%, 10px)",
                    }}
                    className="absolute z-30 inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface px-2.5 py-1.5 text-[11.5px] font-medium shadow-lg transition-colors hover:border-accent/50"
                  >
                    <Highlighter size={12} className="text-accent" />
                    {t("pdf.highlightSelection")}
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{ backgroundColor: colorValue(color) }}
                    />
                  </button>
                )}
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
