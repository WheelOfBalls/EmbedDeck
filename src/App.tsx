import { useEffect, useMemo, useRef, useState } from "react";
import {
  Airplay,
  BadgeCheck,
  Cast,
  Clapperboard,
  Clipboard,
  ExternalLink,
  History,
  MonitorPlay,
  PictureInPicture2,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import {
  buildIframeAttributes,
  parseEmbedInput,
  type EmbedItem,
  type ProtectionMode,
} from "./lib/embed";
import {
  addHistoryItem,
  createHistoryItem,
  loadHistory,
  saveHistory,
  type HistoryItem,
} from "./lib/history";
import { SAMPLE_EMBED } from "./lib/sampleEmbeds";
import { canAttemptCast, castDirectVideo } from "./lib/cast";

type Capability = "ready" | "limited" | "native";

const EMPTY_COPY = "Paste an embed or video URL to start.";

export default function App() {
  const [input, setInput] = useState("");
  const [current, setCurrent] = useState<HistoryItem | null>(null);
  const [history, setHistory] = useState<HistoryItem[]>(() => loadHistory());
  const [message, setMessage] = useState("Popups blocked for protected embeds.");
  const [error, setError] = useState("");
  const [protectionMode, setProtectionMode] = useState<ProtectionMode>("strict");
  const videoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    saveHistory(history);
  }, [history]);

  const capabilityMode: Capability = useMemo(() => {
    if (!current) {
      return "limited";
    }
    return current.kind === "video" ? "native" : "ready";
  }, [current]);
  const protectionState: Capability =
    current?.kind === "iframe" && protectionMode === "compatible" ? "limited" : "ready";

  function loadItem(rawInput = input) {
    try {
      const parsed = parseEmbedInput(rawInput);
      const item = createHistoryItem(parsed);
      setCurrent(item);
      setHistory((items) => addHistoryItem(items, item));
      setInput(rawInput);
      setError("");
      setMessage(
        parsed.kind === "video"
          ? "Native controls ready."
          : protectionMode === "strict"
            ? "Protected embed loaded. Popups blocked."
            : "Compatibility mode loaded. Popup blocking depends on browser/provider.",
      );
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "That embed could not be loaded.");
    }
  }

  async function requestPictureInPicture() {
    if (current?.kind !== "video" || !videoRef.current) {
      setMessage("PiP is controlled inside this embed when the provider supports it.");
      return;
    }

    if (!document.pictureInPictureEnabled || !videoRef.current.requestPictureInPicture) {
      setMessage("Picture-in-Picture is not available in this browser.");
      return;
    }

    try {
      await videoRef.current.requestPictureInPicture();
      setMessage("Picture-in-Picture opened.");
    } catch {
      setMessage("Picture-in-Picture could not open for this video.");
    }
  }

  function requestAirPlay() {
    const video = videoRef.current as (HTMLVideoElement & {
      webkitShowPlaybackTargetPicker?: () => void;
    }) | null;

    if (current?.kind !== "video" || !video) {
      setMessage("AirPlay is controlled inside this embed when the provider supports it.");
      return;
    }

    if (!video.webkitShowPlaybackTargetPicker) {
      setMessage("AirPlay picker is available on supported Apple browsers.");
      return;
    }

    try {
      video.webkitShowPlaybackTargetPicker();
      setMessage("AirPlay picker opened.");
    } catch {
      setMessage("AirPlay picker could not open for this video.");
    }
  }

  async function requestCast() {
    if (!current) {
      setMessage("Load a player first.");
      return;
    }

    try {
      setMessage(await castDirectVideo(current));
    } catch {
      setMessage("Chromecast could not start for this video.");
    }
  }

  function reloadFromHistory(item: HistoryItem) {
    setCurrent(item);
    setInput(item.src);
    setHistory((items) => addHistoryItem(items, createHistoryItem(item)));
    setError("");
    setMessage("Previous embed loaded.");
  }

  function clearHistory() {
    setHistory([]);
    if (current) {
      setCurrent(null);
    }
    setMessage("History cleared.");
  }

  function updateProtectionMode(mode: ProtectionMode) {
    setProtectionMode(mode);
    if (current?.kind !== "iframe") {
      return;
    }

    setMessage(
      mode === "strict"
        ? "Strict protection enabled. Popups blocked."
        : "Compatibility mode enabled. Popup blocking depends on browser/provider.",
    );
  }

  return (
    <main className="app-shell">
      <header className="topbar">
        <div className="brand">
          <span className="brand-mark" aria-hidden="true">
            <MonitorPlay size={22} strokeWidth={2.3} />
          </span>
          <div>
            <h1>EmbedDeck</h1>
            <p>{current ? `${current.provider} player` : EMPTY_COPY}</p>
          </div>
        </div>
        <div className="topbar-status" aria-label="Player capabilities">
          <CapabilityPill
            icon={<ShieldCheck size={16} />}
            label={protectionMode === "compatible" && current?.kind === "iframe" ? "Compatibility" : "Protected embed"}
            state={protectionState}
          />
          <CapabilityPill icon={<PictureInPicture2 size={16} />} label="PiP" state={capabilityMode} />
          <CapabilityPill icon={<Airplay size={16} />} label="AirPlay" state={capabilityMode} />
          <CapabilityPill
            icon={<Cast size={16} />}
            label="Cast"
            state={canAttemptCast(current) ? capabilityMode : "limited"}
          />
        </div>
      </header>

      <section className="workspace" aria-label="Embed player workspace">
        <section className="player-panel" aria-label="Video player">
          <div className="stage-shell">
            {current ? <Player item={current} protectionMode={protectionMode} videoRef={videoRef} /> : <EmptyStage />}
          </div>
          <div className="player-actions" aria-label="Playback actions">
            <button type="button" className="icon-button" onClick={requestPictureInPicture} title="Picture-in-Picture">
              <PictureInPicture2 size={19} />
              <span>PiP</span>
            </button>
            <button type="button" className="icon-button" onClick={requestAirPlay} title="AirPlay">
              <Airplay size={19} />
              <span>AirPlay</span>
            </button>
            <button type="button" className="icon-button" onClick={requestCast} title="Chromecast">
              <Cast size={19} />
              <span>Cast</span>
            </button>
            {current ? (
              <a className="icon-button ghost-link" href={current.src} target="_blank" rel="noreferrer">
                <ExternalLink size={18} />
                <span>Source</span>
              </a>
            ) : null}
          </div>
          <div className="protection-toggle" role="group" aria-label="Embed protection mode">
            <button
              type="button"
              className={protectionMode === "strict" ? "mode-button is-active" : "mode-button"}
              aria-pressed={protectionMode === "strict"}
              onClick={() => updateProtectionMode("strict")}
            >
              Strict
            </button>
            <button
              type="button"
              className={protectionMode === "compatible" ? "mode-button is-active" : "mode-button"}
              aria-pressed={protectionMode === "compatible"}
              onClick={() => updateProtectionMode("compatible")}
            >
              Compatible
            </button>
          </div>
          <p className="status-line" role="status">
            <BadgeCheck size={16} aria-hidden="true" />
            {error || message}
          </p>
        </section>

        <aside className="control-rail" aria-label="Embed controls">
          <form
            className="load-form"
            onSubmit={(event) => {
              event.preventDefault();
              loadItem();
            }}
          >
            <label htmlFor="embed-input">Paste embed or video URL</label>
            <textarea
              id="embed-input"
              value={input}
              onChange={(event) => setInput(event.currentTarget.value)}
              spellCheck={false}
              rows={7}
              placeholder='<iframe src="https://..."></iframe> or https://.../video.mp4'
            />
            <div className="form-actions">
              <button type="submit" className="primary-button">
                <Clipboard size={18} />
                Load player
              </button>
              <button type="button" className="secondary-button" onClick={() => loadItem(SAMPLE_EMBED)}>
                <Clapperboard size={18} />
                Test embed
              </button>
            </div>
          </form>

          <section className="history-panel" aria-label="Previous embeds">
            <div className="rail-heading">
              <div>
                <h2>Previous embeds</h2>
                <p>{history.length ? `${history.length} saved locally` : "Local history"}</p>
              </div>
              <button type="button" className="clear-button" onClick={clearHistory} title="Clear history">
                <Trash2 size={17} />
              </button>
            </div>
            <div className="history-list">
              {history.length ? (
                history.map((item) => (
                  <button
                    type="button"
                    className={item.src === current?.src ? "history-item is-active" : "history-item"}
                    key={item.id}
                    onClick={() => reloadFromHistory(item)}
                    aria-label={`Reload ${item.title}`}
                  >
                    <span className="history-icon" aria-hidden="true">
                      <History size={17} />
                    </span>
                    <span className="history-copy">
                      <strong>{item.provider}</strong>
                      <span>{item.title}</span>
                    </span>
                  </button>
                ))
              ) : (
                <div className="empty-history">No previous embeds</div>
              )}
            </div>
          </section>
        </aside>
      </section>
    </main>
  );
}

function Player({
  item,
  protectionMode,
  videoRef,
}: {
  item: EmbedItem;
  protectionMode: ProtectionMode;
  videoRef: React.RefObject<HTMLVideoElement | null>;
}) {
  if (item.kind === "video") {
    return (
      <video
        aria-label="Native video player"
        className="media-frame"
        controls
        playsInline
        preload="metadata"
        ref={videoRef}
        src={item.src}
        {...{ "x-webkit-airplay": "allow", "webkit-playsinline": "true" }}
      />
    );
  }

  return (
    <iframe
      key={`${item.src}-${protectionMode}`}
      className="media-frame"
      {...buildIframeAttributes(item.title, item.src, protectionMode)}
    />
  );
}

function EmptyStage() {
  return (
    <div className="empty-stage">
      <MonitorPlay size={56} strokeWidth={1.6} aria-hidden="true" />
      <p>{EMPTY_COPY}</p>
    </div>
  );
}

function CapabilityPill({
  icon,
  label,
  state,
}: {
  icon: React.ReactNode;
  label: string;
  state: Capability;
}) {
  return (
    <span className={`capability capability-${state}`}>
      {icon}
      {label}
    </span>
  );
}
