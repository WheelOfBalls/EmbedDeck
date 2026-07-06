import { describe, expect, it } from "vitest";
import { addHistoryItem, createHistoryItem } from "../src/lib/history";

describe("embed history", () => {
  it("deduplicates by source and keeps the newest item first", () => {
    const first = createHistoryItem({
      kind: "iframe",
      src: "https://player.vimeo.com/video/111",
      provider: "Vimeo",
      title: "Vimeo embed",
    });
    const second = createHistoryItem({
      kind: "iframe",
      src: "https://player.vimeo.com/video/222",
      provider: "Vimeo",
      title: "Vimeo embed",
    });
    const duplicate = createHistoryItem({
      kind: "iframe",
      src: "https://player.vimeo.com/video/111",
      provider: "Vimeo",
      title: "Vimeo embed",
    });

    const state = addHistoryItem(addHistoryItem(addHistoryItem([], first), second), duplicate);

    expect(state).toHaveLength(2);
    expect(state[0].src).toBe("https://player.vimeo.com/video/111");
    expect(state[1].src).toBe("https://player.vimeo.com/video/222");
  });

  it("caps stored history", () => {
    const items = Array.from({ length: 36 }, (_, index) =>
      createHistoryItem({
        kind: "video",
        src: `https://cdn.example.com/${index}.mp4`,
        provider: "Direct video",
        title: `${index}.mp4`,
      }),
    );

    const state = items.reduce(addHistoryItem, []);

    expect(state).toHaveLength(24);
    expect(state[0].src).toBe("https://cdn.example.com/35.mp4");
    expect(state[23].src).toBe("https://cdn.example.com/12.mp4");
  });
});
