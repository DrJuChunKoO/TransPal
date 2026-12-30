import {
  useCallback,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import LucideSearch from "~icons/lucide/search";
import LucideX from "~icons/lucide/x";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import type { SearchData } from "@/types/speech";
import {
  getUserFriendlyErrorMessage,
  logError,
  retryWithBackoff,
} from "@/utils/errorHandler";
import { formatDate } from "@/utils/format";
import { searchTranscripts, type SearchHit } from "@/utils/search";

type SearchIndex =
  | { status: "idle" | "loading" }
  | { status: "ready"; data: SearchData[] }
  | { status: "error"; message: string };

async function fetchIndex(): Promise<SearchData[]> {
  const response = await fetch("/search-data.json");
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const data: unknown = await response.json();
  if (!Array.isArray(data)) throw new Error("搜尋資料格式錯誤");
  return data;
}

/**
 * Full-text search. While there is a query the results take the place of the
 * list of conversations (`#browse`), and the query is kept in the address.
 */
export default function Search() {
  const [input, setInput] = useState("");
  // Follows `input`, except while an input method is still composing.
  const [query, setQuery] = useState("");
  const [index, setIndex] = useState<SearchIndex>({ status: "idle" });
  const inputRef = useRef<HTMLInputElement>(null);
  const requested = useRef(false);

  const deferredQuery = useDeferredValue(query.trim());
  const hits = useMemo(
    () =>
      index.status === "ready"
        ? searchTranscripts(index.data, deferredQuery)
        : [],
    [index, deferredQuery],
  );

  /** The index is large, so it is loaded once someone wants to search. */
  const load = useCallback(async () => {
    if (requested.current) return;
    requested.current = true;
    setIndex({ status: "loading" });
    try {
      const data = await retryWithBackoff(fetchIndex, 1, 1000, {
        component: "Search",
        action: "loadIndex",
      });
      if (!data) throw new Error("搜尋資料載入失敗");
      setIndex({ status: "ready", data });
    } catch (error) {
      requested.current = false;
      const cause = error instanceof Error ? error : new Error(String(error));
      logError(cause, { component: "Search", action: "loadIndex" }, "medium");
      setIndex({
        status: "error",
        message: getUserFriendlyErrorMessage(cause),
      });
    }
  }, []);

  const change = (value: string, composing = false) => {
    setInput(value);
    void load();
    if (!composing) setQuery(value);
  };

  useEffect(() => {
    const initial = new URLSearchParams(window.location.search).get("q");
    if (initial) change(initial);
    if (window.location.hash === "#search") inputRef.current?.focus();
    // Only the address the page was opened with matters.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const searching = query.trim() !== "";
  useEffect(() => {
    const browse = document.getElementById("browse");
    if (browse) browse.hidden = searching;
  }, [searching]);

  useEffect(() => {
    const url = new URL(window.location.href);
    const next = query.trim();
    if ((url.searchParams.get("q") ?? "") === next) return;
    if (next) url.searchParams.set("q", next);
    else url.searchParams.delete("q");
    window.history.replaceState(window.history.state, "", url);
  }, [query]);

  return (
    <div>
      <div
        role="search"
        className="border-border bg-card focus-within:border-foreground hover:not-focus-within:border-ring flex h-14 max-w-3xl items-center gap-3 rounded-full border pr-2 pl-5 transition-colors sm:h-16 sm:pl-6"
      >
        <LucideSearch className="text-muted-foreground size-5 shrink-0" />
        <input
          ref={inputRef}
          id="search-input"
          type="search"
          enterKeyHint="search"
          autoComplete="off"
          value={input}
          onFocus={() => void load()}
          onChange={(event) =>
            change(
              event.target.value,
              (event.nativeEvent as InputEvent).isComposing,
            )
          }
          onCompositionEnd={(event) => change(event.currentTarget.value)}
          onKeyDown={(event) => {
            if (event.key === "Escape" && !event.nativeEvent.isComposing) {
              change("");
            }
          }}
          placeholder="搜尋對話內容"
          aria-label="搜尋對話內容"
          className="placeholder:text-muted-foreground h-full min-w-0 flex-1 bg-transparent text-base outline-none sm:text-sm [&::-webkit-search-cancel-button]:hidden"
        />
        {input ? (
          <Button
            variant="ghost"
            size="icon-lg"
            className="text-muted-foreground size-10 cursor-pointer rounded-full"
            aria-label="清除搜尋"
            onClick={() => {
              change("");
              inputRef.current?.focus();
            }}
          >
            <LucideX />
          </Button>
        ) : (
          <kbd className="border-border text-muted-foreground mr-3 hidden h-7 min-w-7 items-center justify-center rounded-lg border px-2 font-sans text-xs sm:flex">
            /
          </kbd>
        )}
      </div>

      {searching && (
        <div className="min-h-[60vh] pt-10 sm:pt-14">
          {index.status === "error" ? (
            <div role="alert">
              <p>{index.message}</p>
              <Button
                variant="outline"
                size="lg"
                className="mt-4 cursor-pointer rounded-full"
                onClick={() => void load()}
              >
                再試一次
              </Button>
            </div>
          ) : index.status !== "ready" ? (
            <p
              role="status"
              className="text-muted-foreground flex items-center gap-2"
            >
              <Spinner />
              正在載入逐字稿
            </p>
          ) : deferredQuery === "" ? null : (
            <Results query={deferredQuery} hits={hits} />
          )}
        </div>
      )}
    </div>
  );
}

function Results({ query, hits }: { query: string; hits: SearchHit[] }) {
  return (
    <>
      <p role="status" className="text-muted-foreground pb-6">
        {hits.length > 0
          ? `${hits.length} 場對話提到「${query}」`
          : `沒有找到包含「${query}」的相關結果`}
      </p>
      <ul>
        {hits.map((hit) => (
          <li
            key={hit.filename}
            className="split border-border gap-y-1 border-t py-8"
          >
            <p className="text-muted-foreground text-xs lg:pt-1">
              <time dateTime={hit.date}>{formatDate(hit.date)}</time>
              {hit.count > 0 && (
                <span className="ml-3 lg:mt-1 lg:ml-0 lg:block">
                  {hit.count} 段
                </span>
              )}
            </p>
            <div>
              <h2 className="text-base leading-snug font-semibold">
                <a
                  href={`/speeches/${hit.filename}/`}
                  className="decoration-2 underline-offset-4 outline-none hover:underline focus-visible:underline"
                >
                  {hit.name}
                </a>
              </h2>
              <ul className="mt-3">
                {hit.snippets.map(({ id, speaker, parts }) => (
                  <li key={id}>
                    <a
                      href={`/speeches/${hit.filename}/#${id}`}
                      className="hover:bg-muted focus-visible:bg-muted -mx-4 block rounded-xl px-4 py-3 leading-relaxed transition-colors outline-none"
                    >
                      <span className="text-muted-foreground block text-xs">
                        {speaker}
                      </span>
                      {parts.map(({ text, match }, i) =>
                        match ? <mark key={i}>{text}</mark> : text,
                      )}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}
