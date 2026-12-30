import { describe, it, expect, vi, beforeEach } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import Search from "./Search";

// Mock fetch for search data
global.fetch = vi.fn();

const mockSearchData = [
  {
    name: "Audrey First Visit",
    date: "2024-02-22",
    filename: "2024-02-22-audrey-first-visit",
    contentSummary: [
      {
        id: "1",
        text: "Hello everyone, this is Audrey Tang",
        speaker: "Audrey Tang",
      },
    ],
  },
  {
    name: "Press Conference",
    date: "2024-03-01",
    filename: "2024-03-01-press-conf",
    contentSummary: [
      {
        id: "1",
        text: "Today we announce new policies",
        speaker: "Minister",
      },
    ],
  },
];

beforeEach(() => {
  vi.clearAllMocks();
  window.history.replaceState(null, "", "/");
  (global.fetch as any).mockResolvedValue({
    ok: true,
    json: async () => mockSearchData,
  });
});

describe("Search Component", () => {
  it("renders search input", async () => {
    render(<Search />);
    // Wait for component to load
    await waitFor(() => {
      expect(screen.getByPlaceholderText("搜尋對話內容")).toBeInTheDocument();
    });
  });

  it("shows results when typing", async () => {
    const user = userEvent.setup();
    render(<Search />);

    // Wait for component to load
    await waitFor(() => {
      expect(screen.getByPlaceholderText("搜尋對話內容")).toBeInTheDocument();
    });

    const searchInput = screen.getByPlaceholderText("搜尋對話內容");
    await user.type(searchInput, "audrey");

    await waitFor(
      () => {
        expect(screen.getByText("Audrey First Visit")).toBeInTheDocument();
      },
      { timeout: 3000 },
    );
  });

  it("shows no results message when no matches", async () => {
    const user = userEvent.setup();
    render(<Search />);

    // Wait for component to load
    await waitFor(() => {
      expect(screen.getByPlaceholderText("搜尋對話內容")).toBeInTheDocument();
    });

    const searchInput = screen.getByPlaceholderText("搜尋對話內容");
    await user.type(searchInput, "nonexistent");

    await waitFor(
      () => {
        expect(
          screen.getByText(/沒有找到.*nonexistent.*的相關結果/i),
        ).toBeInTheDocument();
      },
      { timeout: 3000 },
    );
  });

  it("clears results when input is cleared", async () => {
    const user = userEvent.setup();
    render(<Search />);

    // Wait for component to load
    await waitFor(() => {
      expect(screen.getByPlaceholderText("搜尋對話內容")).toBeInTheDocument();
    });

    const searchInput = screen.getByPlaceholderText("搜尋對話內容");
    await user.type(searchInput, "audrey");

    await waitFor(
      () => {
        expect(screen.getByText("Audrey First Visit")).toBeInTheDocument();
      },
      { timeout: 3000 },
    );

    await user.clear(searchInput);

    await waitFor(
      () => {
        expect(
          screen.queryByText("Audrey First Visit"),
        ).not.toBeInTheDocument();
      },
      { timeout: 3000 },
    );
  });

  it("links each quote to its message", async () => {
    render(<Search />);
    await userEvent.type(screen.getByRole("searchbox"), "policies");
    const quote = await screen.findByRole("link", { name: /announce new/ });
    expect(quote).toHaveAttribute("href", "/speeches/2024-03-01-press-conf/#1");
  });

  it("opens with the query in the address and keeps it there", async () => {
    window.history.replaceState(null, "", "/?q=audrey");
    render(<Search />);
    expect(await screen.findByText("Audrey First Visit")).toBeInTheDocument();
    await userEvent.clear(screen.getByRole("searchbox"));
    expect(window.location.search).toBe("");
  });

  it("hides the list of conversations while searching", async () => {
    render(
      <>
        <Search />
        <div id="browse">列表</div>
      </>,
    );
    await userEvent.type(screen.getByRole("searchbox"), "audrey");
    expect(screen.getByText("列表")).not.toBeVisible();
    await userEvent.clear(screen.getByRole("searchbox"));
    expect(screen.getByText("列表")).toBeVisible();
  });

  it("loads nothing until someone searches", () => {
    render(<Search />);
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it("offers a retry when the index cannot be loaded", async () => {
    (global.fetch as any).mockRejectedValue(new Error("Failed to fetch"));
    render(<Search />);
    fireEvent.change(screen.getByRole("searchbox"), {
      target: { value: "audrey" },
    });
    await screen.findByRole("alert", {}, { timeout: 3000 });
    (global.fetch as any).mockResolvedValue({
      ok: true,
      json: async () => mockSearchData,
    });
    fireEvent.click(screen.getByRole("button", { name: "再試一次" }));
    expect(await screen.findByText("Audrey First Visit")).toBeInTheDocument();
  });
});
