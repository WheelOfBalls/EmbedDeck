import { describe, expect, it } from "vitest";
import {
  buildIframeAttributes,
  parseEmbedInput,
  toChromecastUrl,
} from "../src/lib/embed";

describe("parseEmbedInput", () => {
  it("extracts and preserves a safe iframe embed source", () => {
    const result = parseEmbedInput(
      '<iframe width="560" height="315" src="https://www.youtube.com/embed/dQw4w9WgXcQ?si=test" allowfullscreen></iframe>',
    );

    expect(result.kind).toBe("iframe");
    expect(result.src).toBe("https://www.youtube.com/embed/dQw4w9WgXcQ?si=test");
    expect(result.provider).toBe("YouTube");
    expect(result.title).toBe("YouTube embed");
  });

  it("accepts the supplied embed.st iframe sample as a protected iframe", () => {
    const result = parseEmbedInput(
      '<iframe title="Portugal vs Spain Player" marginheight="0" marginwidth="0" src="https://embed.st/embed/golf/23568/1" scrolling="no" allowfullscreen="yes" allow="encrypted-media; picture-in-picture;" width="100%" height="100%" frameborder="0"></iframe>',
    );

    expect(result.kind).toBe("iframe");
    expect(result.src).toBe("https://embed.st/embed/golf/23568/1");
    expect(result.provider).toBe("Embed");
    expect(result.title).toBe("Embed embed");
  });

  it("normalizes YouTube watch links to privacy-friendly embeds", () => {
    const result = parseEmbedInput("https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=43s");

    expect(result.kind).toBe("iframe");
    expect(result.src).toBe("https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?start=43");
    expect(result.provider).toBe("YouTube");
  });

  it("normalizes Vimeo links to player embeds", () => {
    const result = parseEmbedInput("https://vimeo.com/123456789");

    expect(result.kind).toBe("iframe");
    expect(result.src).toBe("https://player.vimeo.com/video/123456789");
    expect(result.provider).toBe("Vimeo");
  });

  it("accepts direct video URLs for native controls", () => {
    const result = parseEmbedInput("https://cdn.example.com/video/movie.mp4");

    expect(result.kind).toBe("video");
    expect(result.src).toBe("https://cdn.example.com/video/movie.mp4");
    expect(result.provider).toBe("Direct video");
  });

  it("rejects javascript, data, and non-video file URLs", () => {
    expect(() => parseEmbedInput("javascript:alert(1)")).toThrow(/safe/i);
    expect(() => parseEmbedInput("data:text/html,<script>alert(1)</script>")).toThrow(/safe/i);
    expect(() => parseEmbedInput("https://example.com/file.exe")).toThrow(/recognized/i);
  });
});

describe("buildIframeAttributes", () => {
  it("uses sandbox flags that block popups and top navigation", () => {
    const attrs = buildIframeAttributes("Clip");

    expect(attrs.sandbox).toBe("allow-scripts allow-same-origin allow-presentation");
    expect(attrs.allow).toContain("fullscreen");
    expect(attrs.allow).toContain("picture-in-picture");
    expect(attrs.referrerPolicy).toBe("strict-origin-when-cross-origin");
    expect(attrs.title).toBe("Clip");
  });

  it("can omit sandbox for explicit compatibility mode", () => {
    const attrs = buildIframeAttributes("Clip", "https://embed.st/embed/golf/23568/1", "compatible");

    expect(attrs.sandbox).toBeUndefined();
    expect(attrs.allow).toContain("picture-in-picture");
  });
});

describe("toChromecastUrl", () => {
  it("returns castable direct media URLs and skips iframe provider pages", () => {
    expect(toChromecastUrl({ kind: "video", src: "https://cdn.example.com/a.mp4", provider: "Direct video", title: "a.mp4" })).toBe("https://cdn.example.com/a.mp4");
    expect(toChromecastUrl({ kind: "iframe", src: "https://www.youtube-nocookie.com/embed/id", provider: "YouTube", title: "YouTube embed" })).toBeNull();
  });
});
