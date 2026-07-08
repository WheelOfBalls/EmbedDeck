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
  PlayCircle,
  RefreshCw,
  Search,
  ShieldCheck,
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
  type HistoryItem,
} from "./lib/history";
import { SAMPLE_EMBED } from "./lib/sampleEmbeds";
import { canAttemptCast, castDirectVideo } from "./lib/cast";
import {
  fetchGlobalHistory,
  getGlobalHistoryEndpoint,
  publishGlobalHistoryItem,
  type GlobalHistoryStatus,
} from "./lib/globalHistory";
import {
  fetchStreamedMatches,
  fetchStreamedSports,
  fetchStreamsForMatch,
  filterMatches,
  formatMatchTime,
  selectBestStream,
  sortMatches,
  streamToEmbedItem,
  type MatchFeed,
  type MatchSort,
  type StreamedMatch,
  type StreamedSport,
} from "./lib/streamed";

type Capability = "ready" | "limited" | "native";
type MatchStatus = "idle" | "loading" | "ready" | "error";

const EMPTY_COPY = "Paste an embed or video URL to start.";

export default function App() {
  const [input, setInput] = useState("");
  const [current, setCurrent] = useState<HistoryItem | null>(null);
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [historyStatus, setHistoryStatus] = useState<GlobalHistoryStatus>("offline");
  const [message, setMessage] = useState("Popups blocked for protected embeds.");
  const [error, setError] = useState("");
  const [protectionMode, setProtectionMode] = useState<ProtectionMode>("strict");
  const [sports, setSports] = useState<StreamedSport[]>([]);
  const [matches, setMatches] = useState<StreamedMatch[]>([]);
  const [matchFeed, setMatchFeed] = useState<MatchFeed>("live");
  const [matchSort, setMatchSort] = useState<MatchSort>("soonest");
  const [sportFilter, setSportFilter] = useState("");
  const [matchQuery, setMatchQuery] = useState("");
  const [matchStatus, setMatchStatus] = useState<MatchStatus>("idle");
  const [loadingMatchId, setLoadingMatchId] = useState("");
  const videoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    let ignore = false;

    fetchGlobalHistory().then((result) => {
      if (ignore) {
        return;
      }

      setHistory(result.items);
      setHistoryStatus(result.status);
    });

    return () => {
      ignore = true;
    };
  }, []);

  const capabilityMode: Capability = useMemo(() => {
    if (!current) {
      return "limited";
    }
    return current.kind === "video" ? "native" : "ready";
  }, [current]);
  const protectionState: Capability =
    current?.kind === "iframe" && protectionMode === "compatible" ? "limited" : "ready";
  const visibleMatches = useMemo(
    () => sortMatches(filterMatches(matches, sportFilter, matchQuery), matchSort),
    [matches, matchQuery, matchSort, sportFilter],
  );

  async function syncGlobalHistory(item: HistoryItem) {
    const result = await publishGlobalHistoryItem(getGlobalHistoryEndpoint(), item);
    if (result.items.length) {
      setHistory(result.items);
    } else {
      setHistory((items) => addHistoryItem(items, item));
    }
    setHistoryStatus(result.status);
    if (result.status === "error") {
      setMessage("Saved on this screen, but shared history could not sync.");
    }
  }

  function commitEmbedItem(parsed: EmbedItem, rawInput: string, nextMessage: string) {
    const item = createHistoryItem(parsed);
    setCurrent(item);
    setHistory((items) => addHistoryItem(items, item));
    void syncGlobalHistory(item);
    setInput(rawInput);
    setError("");
    setMessage(nextMessage);
  }

  function loadItem(rawInput = input) {
    try {
      const parsed = parseEmbedInput(rawInput);
      commitEmbedItem(
        parsed,
        rawInput,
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

  async function findStreamedMatches(feed = matchFeed) {
    try {
      setMatchStatus("loading");
      setError("");
      const [nextSports, nextMatches] = await Promise.all([fetchStreamedSports(), fetchStreamedMatches(feed)]);
      setSports(nextSports);
      setMatches(nextMatches);
      setMatchStatus("ready");
      setMessage(nextMatches.length ? "Streamed matches ready." : "No Streamed matches found.");
    } catch (caught) {
      setMatchStatus("error");
      setError(caught instanceof Error ? caught.message : "Streamed matches could not be loaded.");
    }
  }

  async function loadStreamedMatch(match: StreamedMatch) {
    try {
      setLoadingMatchId(match.id);
      setError("");
      const stream = selectBestStream(await fetchStreamsForMatch(match));
      if (!stream) {
        throw new Error("No playable Streamed sources were found for this match.");
      }

      const parsed = streamToEmbedItem(match, stream);
      commitEmbedItem(
        parsed,
        `<iframe src="${parsed.src}" allowfullscreen="yes" allow="encrypted-media; picture-in-picture;"></iframe>`,
        protectionMode === "strict"
          ? "Streamed match loaded with strict popup blocking. Use Compatible if the provider requires it."
          : "Streamed match loaded in compatibility mode. Popup blocking depends on browser/provider.",
      );
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "That Streamed match could not be loaded.");
    } finally {
      setLoadingMatchId("");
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

  async function refreshHistory() {
    const result = await fetchGlobalHistory();
    setHistory(result.items);
    setHistoryStatus(result.status);
    setMessage(result.status === "online" ? "Shared history refreshed." : "Shared history is not reachable.");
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

  function updateMatchFeed(value: string) {
    if (!isMatchFeed(value)) {
      return;
    }

    setMatchFeed(value);
    if (matchStatus !== "idle") {
      void findStreamedMatches(value);
    }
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
          <section className="match-panel" aria-label="Streamed match finder">
            <div className="rail-heading">
              <div>
                <h2>Find matches</h2>
                <p>{matchSummary(visibleMatches.length, matches.length, matchStatus)}</p>
              </div>
              <button
                type="button"
                className="clear-button"
                onClick={() => void findStreamedMatches()}
                title="Find matches"
              >
                {matchStatus === "loading" ? <RefreshCw size={17} /> : <Search size={17} />}
              </button>
            </div>
            <div className="match-controls">
              <label>
                Feed
                <select aria-label="Match feed" value={matchFeed} onChange={(event) => updateMatchFeed(event.currentTarget.value)}>
                  <option value="live">Live</option>
                  <option value="today">Today</option>
                  <option value="all">All</option>
                  <option value="popular">Popular</option>
                </select>
              </label>
              <label>
                Sort
                <select
                  aria-label="Sort matches"
                  value={matchSort}
                  onChange={(event) => setMatchSort(event.currentTarget.value as MatchSort)}
                >
                  <option value="soonest">Soonest</option>
                  <option value="popular">Popular first</option>
                  <option value="sport">Sport</option>
                  <option value="title">Title</option>
                </select>
              </label>
            </div>
            <div className="match-controls">
              <label>
                Sport
                <select aria-label="Sport filter" value={sportFilter} onChange={(event) => setSportFilter(event.currentTarget.value)}>
                  <option value="">All sports</option>
                  {sports.map((sport) => (
                    <option key={sport.id} value={sport.id}>
                      {sport.name}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Search
                <input
                  aria-label="Search matches"
                  value={matchQuery}
                  onChange={(event) => setMatchQuery(event.currentTarget.value)}
                  placeholder="Team or match"
                />
              </label>
            </div>
            <div className="match-list">
              {visibleMatches.length ? (
                visibleMatches.map((match) => (
                  <button
                    type="button"
                    className="match-item"
                    key={match.id}
                    onClick={() => void loadStreamedMatch(match)}
                    disabled={!match.sources.length || loadingMatchId === match.id}
                    aria-label={`Load ${match.title}`}
                  >
                    <span className="match-icon" aria-hidden="true">
                      {loadingMatchId === match.id ? <RefreshCw size={17} /> : <PlayCircle size={17} />}
                    </span>
                    <span className="match-copy">
                      <strong>{match.title}</strong>
                      <span>
                        {match.category}
                        {" / "}
                        {formatMatchTime(match.date)}
                        {match.popular ? " / Popular" : ""}
                      </span>
                    </span>
                  </button>
                ))
              ) : (
                <div className="empty-history">
                  {matchStatus === "idle" ? "No matches loaded" : matchStatus === "loading" ? "Finding matches" : "No matches"}
                </div>
              )}
            </div>
          </section>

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
                <p>{historySummary(history.length, historyStatus)}</p>
              </div>
              <button type="button" className="clear-button" onClick={refreshHistory} title="Refresh shared history">
                <RefreshCw size={17} />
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
                <div className="empty-history">
                  {historyStatus === "offline" ? "Global history not configured" : "No previous embeds"}
                </div>
              )}
            </div>
          </section>
        </aside>
      </section>
    </main>
  );
}

function matchSummary(visible: number, total: number, status: MatchStatus) {
  if (status === "loading") {
    return "Finding matches";
  }

  if (status === "error") {
    return "Streamed unavailable";
  }

  if (status === "ready") {
    return visible === total ? `${total} matches` : `${visible} of ${total} matches`;
  }

  return "Streamed API";
}

function historySummary(count: number, status: GlobalHistoryStatus) {
  if (status === "online") {
    return count ? `${count} saved globally` : "Shared globally";
  }

  if (status === "error") {
    return "Global sync unavailable";
  }

  return "Global history offline";
}

function isMatchFeed(value: string): value is MatchFeed {
  return value === "live" || value === "today" || value === "all" || value === "popular";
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
