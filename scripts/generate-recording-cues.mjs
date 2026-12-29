// Aligns the published transcripts with the word timestamps of the recognised
// recordings and writes src/data/recordings/<speech>.json.
//
// Needs the local, git-ignored recordings/ folder:
//   recordings/manifest.json      recording files, source URLs and speeches
//   recordings/merged/<file>.json recognition output with word timestamps
//
// The start/end fields of public/speeches/*.json are not used, because some of
// them are wrong. The exception is TRANSLATIONS, see below.
import { execFile } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { splitPhrases } from "../src/utils/phrases.ts";

const run = promisify(execFile);
const ROOT = path.join(import.meta.dirname, "..");
const OUT_DIR = path.join(ROOT, "src/data/recordings");

// Translated transcripts share no words with the audio, so they fall back to
// one cue per item from their own timestamps.
const TRANSLATIONS = new Set([
  "2024-10-03-harari-legislator-ko-zh",
  "2025-03-10-npr-reporter-interview-zh",
]);

const TOKEN = /[a-z]+(?:'[a-z]+)?|\d+(?:\.\d+)?|[\u3400-\u9fff]/gi;
const FILLER = new Set("嗯啊呃喔哦欸哎唉呢吧嘛啦哈齁呀耶哇誒噢");
const VARIANTS = { 臺: "台", 裏: "裡", 纔: "才", 隻: "只", 麽: "麼" };

// Videos whose owner does not allow playback on other sites. Publish the audio
// elsewhere and change the URL in manifest.json to give these a player.
const NOT_EMBEDDABLE = new Set(["cAio-gujRYg"]);

// An anchor is a token found in both texts. It only counts when most tokens
// around it match too, otherwise it is a chance hit on a common character.
const DENSITY_RADIUS = 12;
const MIN_DENSITY = 0.5;
// Phrases without an anchor are interpolated only across short gaps.
const MAX_INTERPOLATED_TOKENS = 40;
const MIN_RATE = 1.5;
const MAX_RATE = 14;
const TOKEN_SECONDS = 0.2;
// Shorter silences than this keep the previous phrase highlighted.
const BRIDGE_SECONDS = 2;

const readJson = async (file) => JSON.parse(await readFile(file, "utf8"));
const round = (seconds) => Math.round(seconds * 100) / 100;

function tokenize(text) {
  return (text.match(TOKEN) ?? [])
    .map((token) => VARIANTS[token] ?? token.toLowerCase())
    .filter((token) => !FILLER.has(token));
}

/** Recognised tokens with start times, from word timestamps where present. */
function recognisedTokens({ segments, words }) {
  const tokens = [];
  let w = 0;
  for (const segment of segments) {
    const inSegment = [];
    while (w < words.length && words[w].startMs < segment.startMs - 50) w++;
    for (
      let i = w;
      i < words.length && words[i].startMs <= segment.endMs + 50;
      i++
    ) {
      for (const text of tokenize(words[i].text)) {
        inSegment.push({ text, time: words[i].startMs / 1000 });
      }
    }
    const texts = tokenize(segment.text);
    const from = segment.startMs / 1000;
    const length = Math.max(0, segment.endMs / 1000 - from);
    let next = 0;
    texts.forEach((text, i) => {
      // Word timestamps are missing for some segments: spread those evenly.
      const hit = inSegment.findIndex(
        (word, k) => k >= next && k < next + 6 && word.text === text,
      );
      if (hit >= 0) next = hit + 1;
      const time =
        hit >= 0 ? inSegment[hit].time : from + (length * i) / texts.length;
      const previous = tokens.at(-1)?.time ?? 0;
      tokens.push({ text, time: Math.max(previous, time) });
    });
  }
  return tokens;
}

/** Index pairs of the longest common subsequence, computed by `diff`. */
async function matchTokens(a, b) {
  const dir = await mkdtemp(path.join(tmpdir(), "cues-"));
  try {
    await writeFile(path.join(dir, "a"), a.join("\n") + "\n");
    await writeFile(path.join(dir, "b"), b.join("\n") + "\n");
    const { stdout } = await run("diff", ["-d", "a", "b"], {
      cwd: dir,
      maxBuffer: 1 << 28,
    }).catch((error) => {
      if (error.code === 1) return error; // 1 means the files differ
      throw error;
    });
    const matches = new Int32Array(a.length).fill(-1);
    let i = 0;
    let j = 0;
    const keep = (until) => {
      while (i < until) matches[i++] = j++;
    };
    for (const line of stdout.split("\n")) {
      const hunk = /^(\d+)(?:,(\d+))?([acd])(\d+)(?:,(\d+))?$/.exec(line);
      if (!hunk) continue;
      const [, a1, a2 = a1, op, b1, b2 = b1] = hunk;
      keep(op === "a" ? Number(a1) : Number(a1) - 1);
      if (op !== "a") i = Number(a2);
      if (op !== "d") j = Number(b2);
    }
    keep(a.length);
    return matches;
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

function dropChanceMatches(matches) {
  const sums = [0];
  for (const match of matches) sums.push(sums.at(-1) + (match >= 0 ? 1 : 0));
  return matches.map((match, i) => {
    const from = Math.max(0, i - DENSITY_RADIUS);
    const to = Math.min(matches.length, i + DENSITY_RADIUS + 1);
    return (sums[to] - sums[from]) / (to - from) >= MIN_DENSITY ? match : -1;
  });
}

/** Start time per token, or null where the recording has no such speech. */
function timeTokens(matches, recognised) {
  const times = Array.from(matches, (m) => (m < 0 ? null : recognised[m].time));
  let previous = -1;
  for (let i = 0; i <= times.length; i++) {
    if (i < times.length && matches[i] < 0) continue;
    const count = i - previous - 1;
    if (count > 0 && count <= MAX_INTERPOLATED_TOKENS) {
      const before = previous < 0 ? null : times[previous];
      const after = i < times.length ? times[i] : null;
      if (before !== null && after !== null) {
        const rate = (count + 1) / Math.max(0.01, after - before);
        if (rate >= MIN_RATE && rate <= MAX_RATE) {
          for (let k = 1; k <= count; k++) {
            times[previous + k] = before + ((after - before) * k) / (count + 1);
          }
        }
      }
    }
    previous = i;
  }
  return times;
}

function cuesFromTokens(items, times) {
  const cues = {};
  const timed = [];
  let t = 0;
  for (const item of items) {
    cues[item.id] = splitPhrases(item.text).map((phrase) => {
      const own = times.slice(t, (t += tokenize(phrase).length));
      const first = own.findIndex((time) => time !== null);
      if (first < 0) return null;
      const last = own.findLastIndex((time) => time !== null);
      const start = Math.max(0, own[first] - first * TOKEN_SECONDS);
      const end = own[last] + (own.length - last) * TOKEN_SECONDS;
      const cue = [start, end];
      timed.push(cue);
      return cue;
    });
  }
  timed.forEach((cue, i) => {
    const previous = timed[i - 1];
    if (previous) cue[0] = Math.max(cue[0], previous[0]);
    const next = timed[i + 1];
    if (next && next[0] - cue[1] < BRIDGE_SECONDS) cue[1] = next[0];
  });
  for (const cue of timed) {
    cue[1] = round(Math.max(cue[0] + 0.05, cue[1]));
    cue[0] = round(cue[0]);
  }
  return cues;
}

const cuesFromItems = (items) =>
  Object.fromEntries(
    items.map((item) => [item.id, [[round(item.start), round(item.end)]]]),
  );

function toSource({ url, file }) {
  const videoId = /youtube\.com\/watch\?v=([\w-]+)/.exec(url)?.[1];
  if (videoId) return { kind: "youtube", videoId };
  const episode = /soundon\.fm\/p\/([\w-]+)\/episodes\/([\w-]+)/.exec(url);
  return {
    kind: "audio",
    url: episode
      ? `https://rss.soundon.fm/rssf/${episode[1]}/feedurl/${episode[2]}/rssFileVip.mp3`
      : url,
    mimeType: file.endsWith(".mp3") ? "audio/mpeg" : "audio/mp4",
  };
}

async function generate(recording, speech) {
  const base = recording.file.replace(/\.\w+$/, "");
  const recognised = await readJson(
    path.join(ROOT, "recordings/merged", `${base}.json`),
  );
  const { content } = await readJson(
    path.join(ROOT, "public/speeches", `${speech}.json`),
  );
  const items = content.filter((item) => item.type === "speech");
  let cues;
  if (TRANSLATIONS.has(speech)) {
    cues = cuesFromItems(items);
  } else {
    const heard = recognisedTokens(recognised);
    const written = items.flatMap((item) =>
      splitPhrases(item.text).flatMap(tokenize),
    );
    const matches = await matchTokens(
      written,
      heard.map((token) => token.text),
    );
    cues = cuesFromTokens(items, timeTokens(dropChanceMatches(matches), heard));
  }
  const { stdout } = await run("ffprobe", [
    ...["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0"],
    path.join(ROOT, "recordings", recording.file),
  ]);
  await writeFile(
    path.join(OUT_DIR, `${speech}.json`),
    JSON.stringify({
      source: toSource(recording),
      duration: round(Number(stdout)),
      cues,
    }) + "\n",
  );
  const all = Object.values(cues).flat();
  const found = all.filter(Boolean).length;
  console.log(
    `${((found / all.length) * 100).toFixed(1).padStart(5)}%  ${speech}`,
  );
}

const { recordings } = await readJson(
  path.join(ROOT, "recordings/manifest.json"),
);
await Promise.all(
  recordings
    .filter((recording) => !NOT_EMBEDDABLE.has(toSource(recording).videoId))
    .flatMap((recording) =>
      recording.speeches.map((speech) => generate(recording, speech)),
    ),
);
