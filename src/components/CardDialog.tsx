import { Loader2, Sparkles } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type FormEvent, type PointerEvent as ReactPointerEvent } from "react";
import { useTranslation } from "react-i18next";
import { api, type CardMask, type CardSuggestion, type Flashcard } from "../lib/api";
import { loadAiConfig } from "../lib/aiConfig";
import { Modal } from "./Modal";

type CardDialogProps = {
  notePath: string;
  initialFront?: string;
  initialSource?: string;
  onClose: () => void;
  onCreated?: (card: Flashcard) => void;
};

type CardKind = "basic" | "cloze" | "typed" | "image-occlusion";

type NoteImage = { src: string; dataUrl: string };

const TEXTAREA =
  "w-full resize-none rounded-lg border border-line bg-elevated px-3 py-2 text-[12.5px] outline-none transition-colors focus:border-accent";

export function CardDialog({
  notePath,
  initialFront = "",
  initialSource = "",
  onClose,
  onCreated,
}: CardDialogProps) {
  const { t } = useTranslation();
  const [kind, setKind] = useState<CardKind>("basic");
  const [front, setFront] = useState(initialFront);
  const [back, setBack] = useState("");
  const [clozeText, setClozeText] = useState("");
  const [reversed, setReversed] = useState(false);
  const [suggestions, setSuggestions] = useState<CardSuggestion[]>([]);
  const [images, setImages] = useState<NoteImage[]>([]);
  const [imageSrc, setImageSrc] = useState("");
  const [masks, setMasks] = useState<CardMask[]>([]);
  const [draft, setDraft] = useState<CardMask | null>(null);
  const imageRef = useRef<HTMLDivElement | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [aiConfig] = useState(loadAiConfig);
  const [aiBusy, setAiBusy] = useState(false);
  const [aiStatus, setAiStatus] = useState<string | null>(null);

  const selectedImage = useMemo(
    () => images.find((image) => image.src === imageSrc),
    [images, imageSrc],
  );

  useEffect(() => {
    let active = true;
    void api
      .suggestCards(notePath)
      .then((items) => {
        if (active) setSuggestions(items.slice(0, 8));
      })
      .catch(() => {});
    void api
      .readNote(notePath)
      .then(async (note) => {
        const sources = Array.from(
          note.body.matchAll(/!\[[^\]]*\]\(([^)]+)\)/g),
          (match) => match[1],
        ).filter((src) => !/^https?:/i.test(src));
        const loaded: NoteImage[] = [];
        for (const src of Array.from(new Set(sources))) {
          try {
            const dataUrl = await api.readNoteImage(notePath, src);
            loaded.push({ src, dataUrl });
          } catch {
            // Ignore images that cannot be read; the user can still add text cards.
          }
        }
        if (active) {
          setImages(loaded);
          setImageSrc((current) => current || loaded[0]?.src || "");
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [notePath]);

  function imagePoint(event: ReactPointerEvent<HTMLDivElement>) {
    const rect = imageRef.current?.getBoundingClientRect();
    if (!rect) return null;
    return {
      x: Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width)),
      y: Math.min(1, Math.max(0, (event.clientY - rect.top) / rect.height)),
    };
  }

  function startMask(event: ReactPointerEvent<HTMLDivElement>) {
    if (kind !== "image-occlusion") return;
    const point = imagePoint(event);
    if (!point) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    setDraft({
      id: "draft",
      x: point.x,
      y: point.y,
      w: 0,
      h: 0,
    });
  }

  function updateMask(event: ReactPointerEvent<HTMLDivElement>) {
    if (!draft) return;
    const point = imagePoint(event);
    if (!point) return;
    const x = Math.min(draft.x, point.x);
    const y = Math.min(draft.y, point.y);
    setDraft({
      ...draft,
      x,
      y,
      w: Math.abs(point.x - draft.x),
      h: Math.abs(point.y - draft.y),
    });
  }

  function finishMask() {
    if (!draft) return;
    if (draft.w > 0.015 && draft.h > 0.015) {
      setMasks((current) => [
        ...current,
        {
          id: `${Date.now()}-${current.length}`,
          x: draft.x,
          y: draft.y,
          w: draft.w,
          h: draft.h,
        },
      ]);
    }
    setDraft(null);
  }

  function removeMask(id: string) {
    setMasks((current) => current.filter((mask) => mask.id !== id));
  }

  const canSubmit =
    kind === "cloze"
      ? clozeText.includes("{{") && clozeText.includes("::")
      : kind === "image-occlusion"
        ? Boolean(selectedImage) && masks.length > 0
        : Boolean(front.trim() && back.trim());

  async function requestAi() {
    if (aiBusy) return;
    setAiBusy(true);
    setAiStatus(null);
    setError(null);
    try {
      const items = await api.aiSuggestCards(
        notePath,
        aiConfig.endpoint,
        aiConfig.model,
        5,
      );
      setSuggestions((current) => {
        const known = new Set(current.map((item) => item.front.toLowerCase()));
        return [...current, ...items.filter((item) => !known.has(item.front.toLowerCase()))];
      });
      setAiStatus(t("cards.aiDone", { value: items.length }));
    } catch (cause) {
      setAiStatus(String(cause));
    } finally {
      setAiBusy(false);
    }
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!canSubmit || busy) {
      return;
    }

    setBusy(true);
    setError(null);
    try {
      const effectiveKind = kind === "typed" ? "basic" : kind;
      const card = await api.createCardTyped(notePath, {
        kind: effectiveKind,
        front:
          kind === "cloze"
            ? clozeText.trim()
            : kind === "image-occlusion"
              ? front.trim() || t("cards.promptPlaceholder")
              : front.trim(),
        back: kind === "cloze" || kind === "image-occlusion" ? "" : back.trim(),
        cloze: kind === "cloze" ? clozeText.trim() : "",
        image: kind === "image-occlusion" ? selectedImage?.src ?? null : null,
        masks: kind === "image-occlusion" ? masks : [],
        reversed: kind === "basic" || kind === "typed" ? reversed : false,
        typed: kind === "typed",
        sourceText: initialSource || front || clozeText,
      });
      onCreated?.(card);
      onClose();
    } catch (cause) {
      setError(String(cause));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      title={t("cards.dialogTitle")}
      description={t("cards.dialogDescription")}
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="space-y-3">
        <div>
          <span className="mb-1.5 block text-[12px] font-medium">
            {t("cards.type")}
          </span>
          <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
            {(
              [
                ["basic", t("cards.typeBasic")],
                ["cloze", t("cards.typeCloze")],
                ["typed", t("cards.typeTyped")],
                ["image-occlusion", t("cards.typeImage")],
              ] as const
            ).map(([value, label]) => (
              <button
                key={value}
                type="button"
                onClick={() => setKind(value)}
                className={`rounded-lg border px-2 py-1.5 text-[11.5px] font-medium transition-colors ${
                  kind === value
                    ? "border-accent/50 bg-accent-soft text-accent"
                    : "border-line bg-elevated text-muted hover:text-ink"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {aiConfig.enabled && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line bg-elevated px-3 py-2">
            <span className="text-[11px] text-muted">
              {t("cards.aiHint", { model: aiConfig.model })}
            </span>
            <button
              type="button"
              disabled={aiBusy}
              onClick={() => void requestAi()}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-accent/40 bg-accent-soft px-2.5 py-1 text-[11.5px] font-medium text-accent disabled:opacity-40"
            >
              {aiBusy ? <Loader2 size={12} className="animate-spin" /> : <Sparkles size={12} />}
              {aiBusy ? t("cards.aiBusy") : t("cards.aiSuggest")}
            </button>
          </div>
        )}
        {aiStatus && (
          <p className="rounded-lg border border-line bg-elevated px-3 py-2 text-[11.5px] text-muted">
            {aiStatus}
          </p>
        )}

        {suggestions.length > 0 && kind !== "image-occlusion" && (
          <div>
            <p className="mb-1.5 flex items-center gap-1.5 text-[11px] font-medium text-muted">
              <Sparkles size={12} />
              {t("cards.suggestions")}
            </p>
            <div className="flex max-h-24 flex-wrap gap-1.5 overflow-y-auto">
              {suggestions.map((suggestion) => (
                <button
                  key={suggestion.front}
                  type="button"
                  onClick={() => {
                    setKind("basic");
                    setFront(suggestion.front);
                    setBack(suggestion.back);
                  }}
                  className="max-w-full truncate rounded-full border border-line bg-elevated px-2 py-0.5 text-[10.5px] text-muted transition-colors hover:border-accent/40 hover:text-ink"
                >
                  {suggestion.front}
                </button>
              ))}
            </div>
          </div>
        )}

        {kind === "cloze" ? (
          <label className="block">
            <span className="mb-1.5 block text-[12px] font-medium">
              {t("cards.clozeLabel")}
            </span>
            <textarea
              autoFocus
              rows={3}
              value={clozeText}
              onChange={(event) => setClozeText(event.target.value)}
              placeholder={t("cards.clozePlaceholder")}
              className={TEXTAREA}
            />
            <span className="mt-1 block text-[11px] text-muted">
              {t("cards.clozeHint")}
            </span>
          </label>
        ) : kind === "image-occlusion" ? (
          <>
            {images.length === 0 ? (
              <p className="rounded-lg border border-dashed border-line px-3 py-3 text-[12px] text-muted">
                {t("cards.noImages")}
              </p>
            ) : (
              <div className="space-y-2">
                <label className="block">
                  <span className="mb-1.5 block text-[12px] font-medium">
                    {t("cards.imageLabel")}
                  </span>
                  <select
                    value={imageSrc}
                    onChange={(event) => {
                      setImageSrc(event.target.value);
                      setMasks([]);
                    }}
                    className="w-full rounded-lg border border-line bg-elevated px-3 py-2 text-[12.5px] outline-none focus:border-accent"
                  >
                    {images.map((image) => (
                      <option key={image.src} value={image.src}>
                        {image.src}
                      </option>
                    ))}
                  </select>
                </label>
                {selectedImage && (
                  <div>
                    <div
                      ref={imageRef}
                      onPointerDown={startMask}
                      onPointerMove={updateMask}
                      onPointerUp={finishMask}
                      className="relative inline-block max-w-full cursor-crosshair touch-none overflow-hidden rounded-lg border border-line"
                    >
                      <img
                        src={selectedImage.dataUrl}
                        alt=""
                        draggable={false}
                        className="block max-h-72 w-auto max-w-full select-none"
                      />
                      {[...masks, ...(draft && draft.w > 0 ? [draft] : [])].map(
                        (mask) => (
                          <button
                            key={mask.id}
                            type="button"
                            onClick={(event) => {
                              event.stopPropagation();
                              if (mask.id !== "draft") removeMask(mask.id);
                            }}
                            title={t("cards.removeMask")}
                            className="absolute cursor-pointer border border-accent bg-ink/80"
                            style={{
                              left: `${mask.x * 100}%`,
                              top: `${mask.y * 100}%`,
                              width: `${mask.w * 100}%`,
                              height: `${mask.h * 100}%`,
                            }}
                          />
                        ),
                      )}
                    </div>
                    <p className="mt-1.5 text-[11px] text-muted">
                      {t("cards.masksHint", { value: masks.length })}
                    </p>
                  </div>
                )}
              </div>
            )}
            <label className="block">
              <span className="mb-1.5 block text-[12px] font-medium">
                {t("cards.promptLabel")}
              </span>
              <input
                value={front}
                onChange={(event) => setFront(event.target.value)}
                placeholder={t("cards.promptPlaceholder")}
                className="w-full rounded-lg border border-line bg-elevated px-3 py-2 text-[12.5px] outline-none focus:border-accent"
              />
            </label>
          </>
        ) : (
          <>
            <label className="block">
              <span className="mb-1.5 block text-[12px] font-medium">
                {t("cards.front")}
              </span>
              <textarea
                autoFocus
                rows={2}
                value={front}
                onChange={(event) => setFront(event.target.value)}
                placeholder={t("cards.frontPlaceholder")}
                className={TEXTAREA}
              />
            </label>

            <label className="block">
              <span className="mb-1.5 block text-[12px] font-medium">
                {t("cards.backSide")}
              </span>
              <textarea
                rows={3}
                value={back}
                onChange={(event) => setBack(event.target.value)}
                placeholder={t("cards.backPlaceholder")}
                className={TEXTAREA}
              />
            </label>

            {kind === "typed" ? (
              <p className="text-[11px] text-muted">{t("cards.typedHint")}</p>
            ) : (
              <label className="flex items-center gap-2 text-[12px]">
                <input
                  type="checkbox"
                  checked={reversed}
                  onChange={(event) => setReversed(event.target.checked)}
                />
                {t("cards.reversed")}
              </label>
            )}
          </>
        )}

        {error && (
          <p className="rounded-lg border border-warn/30 bg-warn/10 px-3 py-2 text-[12px] text-warn">
            {error}
          </p>
        )}

        <div className="flex items-center justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-line bg-surface px-3.5 py-1.5 text-[12.5px] font-medium transition-colors hover:bg-elevated"
          >
            {t("actions.cancel")}
          </button>
          <button
            type="submit"
            disabled={busy || !canSubmit}
            className="rounded-lg bg-accent px-3.5 py-1.5 text-[12.5px] font-medium text-accent-ink transition-opacity hover:opacity-90 disabled:opacity-40"
          >
            {busy ? t("create.busy") : t("cards.create")}
          </button>
        </div>
      </form>
    </Modal>
  );
}
