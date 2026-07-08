import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import App from "../src/App";

const SAMPLE_IFRAME =
  '<iframe title="Portugal vs Spain Player" marginheight="0" marginwidth="0" src="https://embed.st/embed/golf/23568/1" scrolling="no" allowfullscreen="yes" allow="encrypted-media; picture-in-picture;" width="100%" height="100%" frameborder="0"></iframe>';

describe("EmbedDeck app", () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    vi.stubEnv("VITE_GLOBAL_HISTORY_ENDPOINT", "https://example.com/history");
    globalThis.fetch = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ items: [] }),
      })
      .mockResolvedValue({
        ok: true,
        json: async () => ({ items: [] }),
      });
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("loads a pasted iframe into a protected player", () => {
    render(<App />);

    fireEvent.change(screen.getByLabelText(/paste embed or video url/i), {
      target: { value: SAMPLE_IFRAME },
    });
    fireEvent.click(screen.getByRole("button", { name: /load player/i }));

    const frame = screen.getByTitle("Embed embed");
    expect(frame).toHaveAttribute("src", "https://embed.st/embed/golf/23568/1");
    expect(frame).toHaveAttribute("sandbox", "allow-scripts allow-same-origin allow-presentation");
    expect(frame).not.toHaveAttribute("allowpopups");
    expect(screen.getByText(/popups blocked/i)).toBeInTheDocument();
  });

  it("adds loaded embeds to shared previous embeds and reloads them from the rail", async () => {
    render(<App />);

    fireEvent.change(screen.getByLabelText(/paste embed or video url/i), {
      target: { value: SAMPLE_IFRAME },
    });
    fireEvent.click(screen.getByRole("button", { name: /load player/i }));

    const history = screen.getByLabelText(/previous embeds/i);
    expect(await within(history).findByText("Embed")).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/paste embed or video url/i), {
      target: { value: "https://cdn.example.com/movie.mp4" },
    });
    fireEvent.click(screen.getByRole("button", { name: /load player/i }));
    expect(screen.getByLabelText(/native video player/i)).toHaveAttribute("src", "https://cdn.example.com/movie.mp4");

    fireEvent.click(within(history).getByRole("button", { name: /reload Embed embed/i }));
    expect(screen.getByTitle("Embed embed")).toHaveAttribute("src", "https://embed.st/embed/golf/23568/1");
    await waitFor(() =>
      expect(globalThis.fetch).toHaveBeenCalledWith("https://example.com/history", expect.objectContaining({ method: "POST" })),
    );
  });

  it("lets users switch a sandboxed iframe into compatibility mode", () => {
    render(<App />);

    fireEvent.change(screen.getByLabelText(/paste embed or video url/i), {
      target: { value: SAMPLE_IFRAME },
    });
    fireEvent.click(screen.getByRole("button", { name: /load player/i }));
    expect(screen.getByTitle("Embed embed")).toHaveAttribute("sandbox");

    fireEvent.click(screen.getByRole("button", { name: "Compatible" }));

    expect(screen.getByTitle("Embed embed")).not.toHaveAttribute("sandbox");
    expect(screen.getByText(/compatibility mode/i)).toBeInTheDocument();
  });

  it("finds Streamed matches and loads a selected stream into the protected player", async () => {
    globalThis.fetch = vi.fn(async (input, init) => {
      const url = String(input);

      if (url === "https://example.com/history") {
        if ((init as RequestInit | undefined)?.method === "POST") {
          return { ok: true, json: async () => ({ items: [] }) } as Response;
        }
        return { ok: true, json: async () => ({ items: [] }) } as Response;
      }

      if (url === "https://streamed.pk/api/sports") {
        return {
          ok: true,
          json: async () => [
            { id: "football", name: "Football" },
            { id: "baseball", name: "Baseball" },
          ],
        } as Response;
      }

      if (url === "https://streamed.pk/api/matches/live") {
        return {
          ok: true,
          json: async () => [
            {
              id: "late",
              title: "Late Baseball",
              category: "baseball",
              date: 3_000,
              popular: false,
              teams: null,
              sources: [{ source: "golf", id: "2" }],
            },
            {
              id: "portugal-spain",
              title: "Portugal vs Spain",
              category: "football",
              date: 1_000,
              popular: true,
              teams: null,
              sources: [{ source: "golf", id: "23568" }],
            },
          ],
        } as Response;
      }

      if (url === "https://streamed.pk/api/stream/golf/23568") {
        return {
          ok: true,
          json: async () => [
            {
              id: "23568",
              streamNo: 1,
              language: "English",
              hd: true,
              embedUrl: "https://embed.st/embed/golf/23568/1",
              source: "golf",
            },
          ],
        } as Response;
      }

      throw new Error(`Unexpected fetch ${url}`);
    }) as typeof fetch;

    render(<App />);

    fireEvent.click(screen.getByTitle(/find matches/i));
    expect(await screen.findByText("Portugal vs Spain")).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/sort matches/i), { target: { value: "title" } });
    fireEvent.change(screen.getByLabelText(/sport filter/i), { target: { value: "football" } });
    fireEvent.click(screen.getByRole("button", { name: /load portugal vs spain/i }));

    const frame = await screen.findByTitle("Portugal vs Spain - English HD");
    expect(frame).toHaveAttribute("src", "https://embed.st/embed/golf/23568/1");
    expect(frame).toHaveAttribute("sandbox", "allow-scripts allow-same-origin allow-presentation");
    expect(screen.getByText(/strict popup blocking/i)).toBeInTheDocument();
    await waitFor(() =>
      expect(globalThis.fetch).toHaveBeenCalledWith("https://example.com/history", expect.objectContaining({ method: "POST" })),
    );
  });
});
