import { addHistoryItem, normalizeHistory, type HistoryItem } from "./history";

export type GlobalHistoryStatus = "online" | "offline" | "error";

export type GlobalHistoryResult = {
  items: HistoryItem[];
  status: GlobalHistoryStatus;
};

export type Fetcher = typeof fetch;

const DEFAULT_GLOBAL_HISTORY_ENDPOINT = import.meta.env.VITE_GLOBAL_HISTORY_ENDPOINT ?? "";

export function getGlobalHistoryEndpoint(): string {
  return import.meta.env.VITE_GLOBAL_HISTORY_ENDPOINT ?? DEFAULT_GLOBAL_HISTORY_ENDPOINT;
}

export async function fetchGlobalHistory(
  endpoint = getGlobalHistoryEndpoint(),
  fetcher: Fetcher = fetch,
): Promise<GlobalHistoryResult> {
  if (!endpoint) {
    return { items: [], status: "offline" };
  }

  try {
    const response = await fetcher(endpoint, { cache: "no-store" });
    if (!response.ok) {
      return { items: [], status: "error" };
    }

    return { items: normalizeHistory(await response.json()), status: "online" };
  } catch {
    return { items: [], status: "error" };
  }
}

export async function publishGlobalHistoryItem(
  endpoint: string,
  item: HistoryItem,
  fetcher: Fetcher = fetch,
): Promise<GlobalHistoryResult> {
  if (!endpoint) {
    return { items: [item], status: "offline" };
  }

  const current = await fetchGlobalHistory(endpoint, fetcher);
  const nextItems = addHistoryItem(current.items, item);
  const body = JSON.stringify({
    version: 1,
    updatedAt: new Date().toISOString(),
    items: nextItems,
  });

  try {
    const response = await fetcher(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body,
    });

    if (!response.ok) {
      return { items: nextItems, status: "error" };
    }

    return { items: nextItems, status: "online" };
  } catch {
    return { items: nextItems, status: "error" };
  }
}
