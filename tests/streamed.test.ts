import { describe, expect, it, vi } from "vitest";
import {
  fetchStreamsForMatch,
  filterMatches,
  selectBestStream,
  sortMatches,
  streamToEmbedItem,
  type StreamedMatch,
  type StreamedStream,
} from "../src/lib/streamed";

const matches: StreamedMatch[] = [
  {
    id: "2",
    title: "Portugal vs Spain",
    category: "football",
    date: 2000,
    popular: true,
    sources: [{ source: "golf", id: "23568" }],
  },
  {
    id: "1",
    title: "Late Tennis",
    category: "tennis",
    date: 3000,
    popular: false,
    sources: [{ source: "alpha", id: "tennis" }],
  },
  {
    id: "3",
    title: "Early Baseball",
    category: "baseball",
    date: 1000,
    popular: false,
    sources: [{ source: "bravo", id: "baseball" }],
  },
];

const streams: StreamedStream[] = [
  {
    id: "sd",
    streamNo: 1,
    language: "English",
    hd: false,
    embedUrl: "https://embed.st/embed/golf/23568/1",
    source: "golf",
  },
  {
    id: "hd",
    streamNo: 2,
    language: "English",
    hd: true,
    embedUrl: "https://embed.st/embed/golf/23568/2",
    source: "golf",
  },
];

describe("Streamed API helpers", () => {
  it("sorts matches by requested mode", () => {
    expect(sortMatches(matches, "soonest").map((match) => match.title)).toEqual([
      "Early Baseball",
      "Portugal vs Spain",
      "Late Tennis",
    ]);
    expect(sortMatches(matches, "popular")[0].title).toBe("Portugal vs Spain");
    expect(sortMatches(matches, "sport").map((match) => match.category)).toEqual(["baseball", "football", "tennis"]);
    expect(sortMatches(matches, "title").map((match) => match.title)).toEqual([
      "Early Baseball",
      "Late Tennis",
      "Portugal vs Spain",
    ]);
  });

  it("filters matches by sport and search query", () => {
    expect(filterMatches(matches, "football", "spain")).toHaveLength(1);
    expect(filterMatches(matches, "football", "tennis")).toHaveLength(0);
    expect(filterMatches(matches, "", "baseball")[0].title).toBe("Early Baseball");
  });

  it("fetches streams from the first source that returns playable streams", async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce({ ok: true, json: async () => [] })
      .mockResolvedValueOnce({ ok: true, json: async () => streams });
    const match: StreamedMatch = {
      id: "match",
      title: "Fallback Match",
      category: "football",
      date: 1000,
      popular: false,
      sources: [
        { source: "alpha", id: "empty" },
        { source: "golf", id: "23568" },
      ],
    };

    const result = await fetchStreamsForMatch(match, fetcher);

    expect(fetcher).toHaveBeenCalledTimes(2);
    expect(result).toHaveLength(2);
  });

  it("chooses the best stream and converts it into a protected iframe item", () => {
    const stream = selectBestStream(streams);
    expect(stream?.id).toBe("hd");

    const item = streamToEmbedItem(matches[0], stream!);
    expect(item).toEqual({
      kind: "iframe",
      src: "https://embed.st/embed/golf/23568/2",
      provider: "Streamed",
      title: "Portugal vs Spain - English HD",
    });
  });
});
