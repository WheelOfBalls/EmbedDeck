import type { EmbedItem } from "./embed";

declare global {
  interface Window {
    __onGCastApiAvailable?: (isAvailable: boolean) => void;
    chrome?: {
      cast?: {
        AutoJoinPolicy: {
          ORIGIN_SCOPED: string;
        };
        media: {
          DEFAULT_MEDIA_RECEIVER_APP_ID: string;
          MediaInfo: new (contentId: string, contentType: string) => CastMediaInfo;
          LoadRequest: new (mediaInfo: CastMediaInfo) => CastLoadRequest;
        };
      };
    };
    cast?: {
      framework?: {
        CastContext: {
          getInstance: () => CastContext;
        };
        SessionState: {
          SESSION_STARTED: string;
          SESSION_RESUMED: string;
        };
      };
    };
  }
}

type CastMediaInfo = {
  metadata?: {
    title?: string;
  };
};

type CastLoadRequest = object;

type CastSession = {
  loadMedia: (request: CastLoadRequest) => Promise<unknown>;
};

type CastContext = {
  setOptions: (options: {
    receiverApplicationId: string;
    autoJoinPolicy: string;
  }) => void;
  requestSession: () => Promise<CastSession>;
  getCurrentSession: () => CastSession | null;
};

let sdkPromise: Promise<boolean> | null = null;

export function canAttemptCast(item: EmbedItem | null): boolean {
  return Boolean(item && item.kind === "video");
}

export async function loadCastSdk(): Promise<boolean> {
  if (window.cast?.framework && window.chrome?.cast) {
    return true;
  }

  if (sdkPromise) {
    return sdkPromise;
  }

  sdkPromise = new Promise((resolve) => {
    const existingScript = document.querySelector<HTMLScriptElement>("script[data-embeddeck-cast]");
    if (existingScript) {
      resolve(Boolean(window.cast?.framework && window.chrome?.cast));
      return;
    }

    window.__onGCastApiAvailable = (isAvailable: boolean) => {
      if (isAvailable && window.cast?.framework && window.chrome?.cast) {
        const context = window.cast.framework.CastContext.getInstance();
        context.setOptions({
          receiverApplicationId: window.chrome.cast.media.DEFAULT_MEDIA_RECEIVER_APP_ID,
          autoJoinPolicy: window.chrome.cast.AutoJoinPolicy.ORIGIN_SCOPED,
        });
        resolve(true);
        return;
      }

      resolve(false);
    };

    const script = document.createElement("script");
    script.async = true;
    script.dataset.embeddeckCast = "true";
    script.src = "https://www.gstatic.com/cv/js/sender/v1/cast_sender.js?loadCastFramework=1";
    script.onerror = () => resolve(false);
    document.head.append(script);
  });

  return sdkPromise;
}

export async function castDirectVideo(item: EmbedItem): Promise<string> {
  if (item.kind !== "video") {
    return "Chromecast is handled by the embed provider for this player.";
  }

  const available = await loadCastSdk();
  if (!available || !window.cast?.framework || !window.chrome?.cast) {
    return "Chromecast is not available in this browser.";
  }

  const context = window.cast.framework.CastContext.getInstance();
  const session = context.getCurrentSession() ?? (await context.requestSession());
  const mediaInfo = new window.chrome.cast.media.MediaInfo(item.src, contentTypeForUrl(item.src));
  mediaInfo.metadata = { title: item.title };
  await session.loadMedia(new window.chrome.cast.media.LoadRequest(mediaInfo));
  return "Casting started.";
}

function contentTypeForUrl(src: string): string {
  const path = new URL(src).pathname.toLowerCase();

  if (path.endsWith(".webm")) {
    return "video/webm";
  }

  if (path.endsWith(".m3u8")) {
    return "application/x-mpegURL";
  }

  if (path.endsWith(".ogg") || path.endsWith(".ogv")) {
    return "video/ogg";
  }

  return "video/mp4";
}
