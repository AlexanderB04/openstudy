import { Sparkles } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { api, type CardSuggestion, type Flashcard } from "../lib/api";
import { Modal } from "./Modal";

type CardDialogProps = {
  notePath: string;
  initialFront?: string;
  initialSource?: string;
  onClose: () => void;
  onCreated?: (card: Flashcard) => void;
};

export function CardDialog({
  notePath,
  initialFront = "",
  initialSource = "",
  onClose,
  onCreated,
}: CardDialogProps) {
  const { t } = useTranslation();
  const [front, setFront] = useState(initialFront);
  const [back, setBack] = useState("");
  const [suggestions, setSuggestions] = useState<CardSuggestion[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void api
      .suggestCards(notePath)
      .then((items) => {
        if (active) setSuggestions(items.slice(0, 6));
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [notePath]);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!front.trim() || !back.trim() || busy) {
      return;
    }

    setBusy(true);
    setError(null);
    try {
      const card = await api.createCard(
        notePath,
        front,
        back,
        initialSource || front,
      );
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
        {suggestions.length > 0 && (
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
            className="w-full resize-none rounded-lg border border-line bg-elevated px-3 py-2 text-[12.5px] outline-none transition-colors focus:border-accent"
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
            className="w-full resize-none rounded-lg border border-line bg-elevated px-3 py-2 text-[12.5px] outline-none transition-colors focus:border-accent"
          />
        </label>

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
            disabled={busy || !front.trim() || !back.trim()}
            className="rounded-lg bg-accent px-3.5 py-1.5 text-[12.5px] font-medium text-accent-ink transition-opacity hover:opacity-90 disabled:opacity-40"
          >
            {busy ? t("create.busy") : t("cards.create")}
          </button>
        </div>
      </form>
    </Modal>
  );
}
