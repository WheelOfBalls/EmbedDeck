export type EmbedKind = "iframe" | "video";
export type ProtectionMode = "strict" | "compatible";

export type EmbedItem = {
  kind: EmbedKind;
  src: string;
  provider: string;
  title: string;
};

export type IframeAttributes = {
  title: string;
  src: string;
  sandbox?: string;
  allow: string;
  allowFullScreen: boolean;
  loading: "lazy";
  referrerPolicy: "strict-origin-when-cross-origin";
};

const DIRECT_VIDEO_EXTENSIONS = new Set(["mp4", "m4v", "webm", "mov", "ogg", "ogv", "m3u8"]);
const SAFE_PROTOCOLS = new Set(["https:", "http:"]);
const YOUTUBE_HOSTS = new Set([
  "youtube.com",
  "www.youtube.com",
  "m.youtube.com",
  "youtu.be",
  "youtube-nocookie.com",
  "www.youtube-nocookie.com",
]);

export function parseEmbedInput(input: string): EmbedItem {
  const trimmed = input.trim();

  if (!trimmed) {
    throw new Error("Paste a safe iframe embed or a recognized video URL.");
  }

  const iframeSource = extractIframeSource(trimmed);
  const source = iframeSource ?? trimmed;
  const url = parseSafeUrl(source);

  if (iframeSource) {
    const provider = providerFromHost(url.hostname);
    return {
      kind: "iframe",
      src: url.toString(),
      provider,
      title: `${provider} embed`,
    };
  }

  const normalized = normalizeProviderUrl(url);
  if (normalized) {
    return normalized;
  }

  if (isDirectVideoUrl(url)) {
    const title = decodeURIComponent(url.pathname.split("/").pop() || "Direct video");
    return {
      kind: "video",
      src: url.toString(),
      provider: "Direct video",
      title,
    };
  }

  throw new Error("That URL is safe, but it is not a recognized video or embed URL.");
}

export function buildIframeAttributes(
  title: string,
  src = "",
  protectionMode: ProtectionMode = "strict",
): IframeAttributes {
  return {
    title,
    src,
    sandbox: protectionMode === "strict" ? "allow-scripts allow-same-origin allow-presentation" : undefined,
    allow:
      "accelerometer; autoplay; encrypted-media; fullscreen; gyroscope; picture-in-picture; web-share; xr-spatial-tracking",
    allowFullScreen: true,
    loading: "lazy",
    referrerPolicy: "strict-origin-when-cross-origin",
  };
}

export function toChromecastUrl(item: EmbedItem): string | null {
  return item.kind === "video" ? item.src : null;
}

function extractIframeSource(input: string): string | null {
  if (!/<iframe[\s>]/i.test(input)) {
    return null;
  }

  const template = document.createElement("template");
  template.innerHTML = input;
  const iframe = template.content.querySelector("iframe");
  return iframe?.getAttribute("src") ?? null;
}

function parseSafeUrl(value: string): URL {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error("Paste a full, safe HTTPS embed or video URL.");
  }

  if (!SAFE_PROTOCOLS.has(url.protocol)) {
    throw new Error("Only safe HTTP and HTTPS media URLs are allowed.");
  }

  return url;
}

function normalizeProviderUrl(url: URL): EmbedItem | null {
  if (YOUTUBE_HOSTS.has(url.hostname)) {
    const videoId = youtubeIdFromUrl(url);
    if (!videoId) {
      return null;
    }

    const embed = new URL(`https://www.youtube-nocookie.com/embed/${videoId}`);
    const start = youtubeStartSeconds(url);
    if (start > 0) {
      embed.searchParams.set("start", String(start));
    }

    return {
      kind: "iframe",
      src: embed.toString(),
      provider: "YouTube",
      title: "YouTube embed",
    };
  }

  if (url.hostname === "vimeo.com" || url.hostname === "www.vimeo.com") {
    const id = url.pathname.split("/").filter(Boolean)[0];
    if (!id || !/^\d+$/.test(id)) {
      return null;
    }

    return {
      kind: "iframe",
      src: `https://player.vimeo.com/video/${id}`,
      provider: "Vimeo",
      title: "Vimeo embed",
    };
  }

  if (url.hostname === "player.vimeo.com") {
    return {
      kind: "iframe",
      src: url.toString(),
      provider: "Vimeo",
      title: "Vimeo embed",
    };
  }

  return null;
}

function youtubeIdFromUrl(url: URL): string | null {
  if (url.hostname === "youtu.be") {
    return cleanYoutubeId(url.pathname.slice(1));
  }

  if (url.pathname.startsWith("/embed/")) {
    return cleanYoutubeId(url.pathname.split("/")[2]);
  }

  return cleanYoutubeId(url.searchParams.get("v") ?? "");
}

function cleanYoutubeId(value: string): string | null {
  const match = value.match(/^[A-Za-z0-9_-]{6,}$/);
  return match ? value : null;
}

function youtubeStartSeconds(url: URL): number {
  const raw = url.searchParams.get("start") ?? url.searchParams.get("t") ?? "";
  const simple = raw.match(/^(\d+)s?$/);
  if (simple) {
    return Number(simple[1]);
  }

  const parts = raw.match(/(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?/);
  if (!parts) {
    return 0;
  }

  const hours = Number(parts[1] ?? 0);
  const minutes = Number(parts[2] ?? 0);
  const seconds = Number(parts[3] ?? 0);
  return hours * 3600 + minutes * 60 + seconds;
}

function isDirectVideoUrl(url: URL): boolean {
  const extension = url.pathname.split(".").pop()?.toLowerCase();
  return Boolean(extension && DIRECT_VIDEO_EXTENSIONS.has(extension));
}

function providerFromHost(hostname: string): string {
  if (YOUTUBE_HOSTS.has(hostname)) {
    return "YouTube";
  }

  if (hostname === "player.vimeo.com" || hostname === "vimeo.com" || hostname === "www.vimeo.com") {
    return "Vimeo";
  }

  return hostname
    .replace(/^www\./, "")
    .split(".")
    .filter(Boolean)
    .slice(0, -1)
    .join(".")
    .replace(/\b\w/g, (letter) => letter.toUpperCase()) || "Video";
}
