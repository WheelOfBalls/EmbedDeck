import type { EmbedItem } from "./embed";

export type HistoryItem = EmbedItem & {
  id: string;
  addedAt: string;
};

export const HISTORY_LIMIT = 24;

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

export function normalizeHistory(payload: unknown): HistoryItem[] {
  const document = unwrapHistoryPayload(payload);
  const maybeItems =
    Array.isArray(document) ? document : document && typeof document === "object" ? (document as { items?: unknown }).items : [];

  if (!Array.isArray(maybeItems)) {
    return [];
  }

  const seen = new Set<string>();
  return [...maybeItems.filter(isHistoryItem)]
    .sort((left, right) => Date.parse(right.addedAt) - Date.parse(left.addedAt))
    .filter((item) => {
      if (seen.has(item.src)) {
        return false;
      }
      seen.add(item.src);
      return true;
    })
    .slice(0, HISTORY_LIMIT);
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
    isHttpUrl(candidate.src) &&
    !Number.isNaN(Date.parse(candidate.addedAt)) &&
    typeof candidate.provider === "string" &&
    typeof candidate.title === "string" &&
    (candidate.kind === "iframe" || candidate.kind === "video")
  );
}

function unwrapHistoryPayload(payload: unknown): unknown {
  if (payload && typeof payload === "object" && "data" in payload) {
    return (payload as { data?: unknown }).data;
  }
  return payload;
}

function isHttpUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:";
  } catch {
    return false;
  }
}

function stableId(value: string): string {
  let hash = 0;
  for (let index = 0; index < value.length; index += 1) {
    hash = (hash << 5) - hash + value.charCodeAt(index);
    hash |= 0;
  }
  return `embed-${Math.abs(hash).toString(36)}`;
}
