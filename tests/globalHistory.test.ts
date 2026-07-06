import { describe, expect, it, vi } from "vitest";
import { fetchGlobalHistory, publishGlobalHistoryItem } from "../src/lib/globalHistory";
import { createHistoryItem } from "../src/lib/history";

describe("global history client", () => {
  it("fetches normalized shared history from a JSON endpoint", async () => {
    const fetcher = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        items: [
          createHistoryItem({
            kind: "iframe",
            src: "https://embed.st/embed/golf/23568/1",
            provider: "Embed",
            title: "Embed embed",
          }),
        ],
      }),
    });

    const result = await fetchGlobalHistory("https://example.com/history", fetcher);

    expect(fetcher).toHaveBeenCalledWith("https://example.com/history", { cache: "no-store" });
    expect(result.items).toHaveLength(1);
    expect(result.items[0].src).toBe("https://embed.st/embed/golf/23568/1");
    expect(result.status).toBe("online");
  });

  it("publishes a new item by merging and replacing the shared document", async () => {
    const newItem = createHistoryItem({
      kind: "video",
      src: "https://cdn.example.com/movie.mp4",
      provider: "Direct video",
      title: "movie.mp4",
    });
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ items: [] }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ items: [newItem] }),
      });

    const result = await publishGlobalHistoryItem("https://example.com/history", newItem, fetcher);

    expect(fetcher).toHaveBeenNthCalledWith(1, "https://example.com/history", { cache: "no-store" });
    expect(fetcher).toHaveBeenNthCalledWith(
      2,
      "https://example.com/history",
      expect.objectContaining({
        method: "POST",
        headers: { "Content-Type": "application/json" },
      }),
    );
    const postBody = JSON.parse(fetcher.mock.calls[1][1].body);
    expect(postBody.items[0].src).toBe("https://cdn.example.com/movie.mp4");
    expect(result.items).toHaveLength(1);
    expect(result.status).toBe("online");
  });

  it("returns offline status when no endpoint is configured", async () => {
    const result = await fetchGlobalHistory("", vi.fn());

    expect(result).toEqual({ items: [], status: "offline" });
  });
});
