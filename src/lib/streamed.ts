import type { EmbedItem } from "./embed";

export type StreamedSport = {
  id: string;
  name: string;
};

export type StreamedSource = {
  source: string;
  id: string;
};

export type StreamedMatch = {
  id: string;
  title: string;
  category: string;
  date: number;
  poster?: string;
  popular: boolean;
  teams?: {
    home?: {
      name: string;
      badge: string;
    };
    away?: {
      name: string;
      badge: string;
    };
  } | null;
  sources: StreamedSource[];
};

export type StreamedStream = {
  id: string;
  streamNo: number;
  language: string;
  hd: boolean;
  embedUrl: string;
  source: string;
  viewers?: number;
};

export type MatchFeed = "live" | "today" | "all" | "popular";
export type MatchSort = "soonest" | "popular" | "sport" | "title";

export type Fetcher = typeof fetch;

const STREAMED_API_BASE = "https://streamed.pk/api";

export async function fetchStreamedSports(fetcher: Fetcher = fetch): Promise<StreamedSport[]> {
  const response = await fetcher(`${STREAMED_API_BASE}/sports`);
  if (!response.ok) {
    throw new Error("Streamed sports are not reachable.");
  }
  return normalizeSports(await response.json());
}

export async function fetchStreamedMatches(feed: MatchFeed, fetcher: Fetcher = fetch): Promise<StreamedMatch[]> {
  const response = await fetcher(`${STREAMED_API_BASE}/${matchesPath(feed)}`);
  if (!response.ok) {
    throw new Error("Streamed matches are not reachable.");
  }
  return normalizeMatches(await response.json());
}

export async function fetchStreamsForMatch(match: StreamedMatch, fetcher: Fetcher = fetch): Promise<StreamedStream[]> {
  for (const source of match.sources) {
    const response = await fetcher(
      `${STREAMED_API_BASE}/stream/${encodeURIComponent(source.source)}/${encodeURIComponent(source.id)}`,
    );

    if (!response.ok) {
      continue;
    }

    const streams = normalizeStreams(await response.json());
    if (streams.length) {
      return streams;
    }
  }

  throw new Error("No playable Streamed sources were found for this match.");
}

export function sortMatches(matches: StreamedMatch[], sort: MatchSort): StreamedMatch[] {
  return [...matches].sort((left, right) => {
    if (sort === "popular") {
      const popularity = Number(right.popular) - Number(left.popular);
      if (popularity !== 0) {
        return popularity;
      }
      return left.date - right.date;
    }

    if (sort === "sport") {
      const sport = left.category.localeCompare(right.category);
      if (sport !== 0) {
        return sport;
      }
      return left.date - right.date;
    }

    if (sort === "title") {
      return left.title.localeCompare(right.title);
    }

    return left.date - right.date;
  });
}

export function filterMatches(matches: StreamedMatch[], sportId: string, query: string): StreamedMatch[] {
  const normalizedQuery = query.trim().toLowerCase();
  return matches.filter((match) => {
    const sportMatch = !sportId || match.category === sportId;
    const queryMatch =
      !normalizedQuery ||
      [match.title, match.category, match.teams?.home?.name, match.teams?.away?.name]
        .filter(Boolean)
        .some((value) => value?.toLowerCase().includes(normalizedQuery));
    return sportMatch && queryMatch;
  });
}

export function selectBestStream(streams: StreamedStream[]): StreamedStream | null {
  return [...streams].sort((left, right) => {
    const hd = Number(right.hd) - Number(left.hd);
    if (hd !== 0) {
      return hd;
    }

    const english = Number(isEnglish(right.language)) - Number(isEnglish(left.language));
    if (english !== 0) {
      return english;
    }

    return left.streamNo - right.streamNo;
  })[0] ?? null;
}

export function streamToEmbedItem(match: StreamedMatch, stream: StreamedStream): EmbedItem {
  const embedUrl = parseRequiredStreamUrl(stream.embedUrl);
  const language = stream.language || "Stream";
  return {
    kind: "iframe",
    src: embedUrl.toString(),
    provider: "Streamed",
    title: `${match.title} - ${language}${stream.hd ? " HD" : ""}`,
  };
}

export function formatMatchTime(date: number): string {
  if (!Number.isFinite(date)) {
    return "Time TBA";
  }

  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(date));
}

function matchesPath(feed: MatchFeed): string {
  if (feed === "today") {
    return "matches/all-today";
  }

  if (feed === "all") {
    return "matches/all";
  }

  if (feed === "popular") {
    return "matches/all/popular";
  }

  return "matches/live";
}

function normalizeSports(payload: unknown): StreamedSport[] {
  if (!Array.isArray(payload)) {
    return [];
  }

  return payload.filter(isSport);
}

function normalizeMatches(payload: unknown): StreamedMatch[] {
  if (!Array.isArray(payload)) {
    return [];
  }

  return payload.filter(isMatch);
}

function normalizeStreams(payload: unknown): StreamedStream[] {
  if (!Array.isArray(payload)) {
    return [];
  }

  return payload.filter(isStream).filter((stream) => Boolean(parseOptionalStreamUrl(stream.embedUrl)));
}

function isSport(value: unknown): value is StreamedSport {
  if (!value || typeof value !== "object") {
    return false;
  }

  const candidate = value as Partial<StreamedSport>;
  return typeof candidate.id === "string" && typeof candidate.name === "string";
}

function isMatch(value: unknown): value is StreamedMatch {
  if (!value || typeof value !== "object") {
    return false;
  }

  const candidate = value as Partial<StreamedMatch>;
  return (
    typeof candidate.id === "string" &&
    typeof candidate.title === "string" &&
    typeof candidate.category === "string" &&
    typeof candidate.date === "number" &&
    typeof candidate.popular === "boolean" &&
    Array.isArray(candidate.sources) &&
    candidate.sources.every(isSource)
  );
}

function isSource(value: unknown): value is StreamedSource {
  if (!value || typeof value !== "object") {
    return false;
  }

  const candidate = value as Partial<StreamedSource>;
  return typeof candidate.source === "string" && typeof candidate.id === "string";
}

function isStream(value: unknown): value is StreamedStream {
  if (!value || typeof value !== "object") {
    return false;
  }

  const candidate = value as Partial<StreamedStream>;
  return (
    typeof candidate.id === "string" &&
    typeof candidate.streamNo === "number" &&
    typeof candidate.language === "string" &&
    typeof candidate.hd === "boolean" &&
    typeof candidate.embedUrl === "string" &&
    typeof candidate.source === "string"
  );
}

function parseRequiredStreamUrl(value: string): URL {
  const url = new URL(value);
  if (url.protocol !== "https:" && url.protocol !== "http:") {
    throw new Error("Only HTTP and HTTPS Streamed embeds are allowed.");
  }
  return url;
}

function parseOptionalStreamUrl(value: string): URL | null {
  try {
    return parseRequiredStreamUrl(value);
  } catch {
    return null;
  }
}

function isEnglish(value: string): boolean {
  return value.toLowerCase().includes("english");
}
