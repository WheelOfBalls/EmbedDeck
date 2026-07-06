import type { EmbedItem } from "./embed";

export type HistoryItem = EmbedItem & {
  id: string;
  addedAt: string;
};

export const HISTORY_LIMIT = 24;
export const HISTORY_STORAGE_KEY = "embeddeck.history.v1";

export function createHistoryItem(item: EmbedItem, now = new Date()): HistoryItem {
  return {
    ...item,
    id: stableId(item.src),
    addedAt: now.toISOString(),
  };
}

export function addHistoryItem(history: HistoryItem[], item: HistoryItem): HistoryItem[] {
  const withoutDuplicate = history.filter((entry) => entry.src !== item.src);
  return [item, ...withoutDuplicate].slice(0, HISTORY_LIMIT);
}

export function loadHistory(storage: Storage = window.localStorage): HistoryItem[] {
  try {
    const raw = storage.getItem(HISTORY_STORAGE_KEY);
    if (!raw) {
      return [];
    }

    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter(isHistoryItem).slice(0, HISTORY_LIMIT) : [];
  } catch {
    return [];
  }
}

export function saveHistory(history: HistoryItem[], storage: Storage = window.localStorage): void {
  storage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(history.slice(0, HISTORY_LIMIT)));
}

function isHistoryItem(value: unknown): value is HistoryItem {
  if (!value || typeof value !== "object") {
    return false;
  }

  const candidate = value as Partial<HistoryItem>;
  return (
    typeof candidate.id === "string" &&
    typeof candidate.addedAt === "string" &&
    typeof candidate.src === "string" &&
    typeof candidate.provider === "string" &&
    typeof candidate.title === "string" &&
    (candidate.kind === "iframe" || candidate.kind === "video")
  );
}

function stableId(value: string): string {
  let hash = 0;
  for (let index = 0; index < value.length; index += 1) {
    hash = (hash << 5) - hash + value.charCodeAt(index);
    hash |= 0;
  }
  return `embed-${Math.abs(hash).toString(36)}`;
}
