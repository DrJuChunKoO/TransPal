import type { RecordingSource } from "../types/recording";

/** Page where the recording can be opened outside the player. */
export function sourceUrl(source: RecordingSource): string {
  return source.kind === "youtube"
    ? `https://www.youtube.com/watch?v=${source.videoId}`
    : source.url;
}

export type PlaybackStatus = "loading" | "playing" | "paused" | "error";

/** What the player needs from a media source, whichever one plays it. */
export interface MediaEngine {
  play(): void;
  pause(): void;
  seek(seconds: number): void;
  setRate(rate: number): void;
  getTime(): number;
  destroy(): void;
}

interface EngineOptions {
  /** Empty element the engine may render into. */
  container: HTMLElement;
  startAt: number;
  rate: number;
  onStatus: (status: PlaybackStatus) => void;
}

/** Creates an engine that starts playing as soon as it can. */
export function createMediaEngine(
  source: RecordingSource,
  options: EngineOptions,
): MediaEngine {
  return source.kind === "youtube"
    ? createYouTubeEngine(source.videoId, options)
    : createAudioEngine(source.url, source.mimeType, options);
}

function createAudioEngine(
  url: string,
  mimeType: string,
  { container, startAt, rate, onStatus }: EngineOptions,
): MediaEngine {
  const audio = document.createElement("audio");
  // IPFS gateways serve application/octet-stream, so name the type here.
  const source = document.createElement("source");
  source.src = url;
  source.type = mimeType;
  audio.append(source);
  audio.preload = "auto";
  audio.defaultPlaybackRate = rate;
  audio.playbackRate = rate;
  // Seeking before the metadata has loaded is ignored by some browsers.
  let pendingSeek: number | null = startAt;

  const play = () => {
    audio.play().catch((error: DOMException) => {
      // AbortError: pause() or destroy() came first. Load failures arrive
      // through the error events.
      if (error.name === "NotAllowedError") onStatus("paused");
    });
  };
  const settle = () => onStatus(audio.paused ? "paused" : "playing");
  audio.addEventListener("loadedmetadata", () => {
    if (pendingSeek !== null) audio.currentTime = pendingSeek;
    pendingSeek = null;
  });
  audio.addEventListener("waiting", () => onStatus("loading"));
  audio.addEventListener("playing", settle);
  audio.addEventListener("pause", settle);
  audio.addEventListener("seeked", settle);
  audio.addEventListener("error", () => onStatus("error"));
  source.addEventListener("error", () => onStatus("error"));

  container.append(audio);
  onStatus("loading");
  play();

  return {
    play,
    pause: () => audio.pause(),
    seek: (seconds) => {
      if (audio.readyState === 0) pendingSeek = seconds;
      else audio.currentTime = seconds;
    },
    setRate: (next) => {
      audio.defaultPlaybackRate = next;
      audio.playbackRate = next;
    },
    getTime: () => pendingSeek ?? audio.currentTime,
    destroy: () => {
      audio.pause();
      source.remove();
      audio.removeAttribute("src");
      audio.load();
      audio.remove();
    },
  };
}

// The part of the YouTube IFrame Player API used here.
// https://developers.google.com/youtube/iframe_api_reference
interface YouTubePlayer {
  playVideo(): void;
  pauseVideo(): void;
  seekTo(seconds: number, allowSeekAhead: boolean): void;
  setPlaybackRate(rate: number): void;
  getCurrentTime(): number;
  destroy(): void;
}

interface YouTubeApi {
  Player: new (
    element: HTMLElement,
    options: {
      host: string;
      width: string;
      height: string;
      videoId: string;
      playerVars: Record<string, string | number>;
      events: {
        onReady: () => void;
        onStateChange: (event: { data: number }) => void;
        onError: () => void;
      };
    },
  ) => YouTubePlayer;
}

declare global {
  interface Window {
    YT?: YouTubeApi;
    onYouTubeIframeAPIReady?: () => void;
  }
}

const YOUTUBE_STATUS: Record<number, PlaybackStatus> = {
  0: "paused", // ended
  1: "playing",
  2: "paused",
  3: "loading", // buffering
};

let youTubeApi: Promise<YouTubeApi> | null = null;

function loadYouTubeApi(): Promise<YouTubeApi> {
  youTubeApi ??= new Promise<YouTubeApi>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "https://www.youtube.com/iframe_api";
    script.onerror = () => {
      script.remove();
      youTubeApi = null; // let a retry load it again
      reject(new Error("Failed to load the YouTube player"));
    };
    window.onYouTubeIframeAPIReady = () => window.YT && resolve(window.YT);
    document.head.append(script);
  });
  return youTubeApi;
}

function createYouTubeEngine(
  videoId: string,
  { container, startAt, rate, onStatus }: EngineOptions,
): MediaEngine {
  let player: YouTubePlayer | null = null;
  let ready = false;
  let started = false;
  let destroyed = false;
  // Commands given before the player is ready are applied once it is.
  const pending = { time: startAt, rate, playing: true };

  onStatus("loading");
  loadYouTubeApi().then(
    (api) => {
      if (destroyed) return;
      const target = document.createElement("div");
      container.append(target);
      player = new api.Player(target, {
        host: "https://www.youtube-nocookie.com",
        width: "100%",
        height: "100%",
        videoId,
        playerVars: { playsinline: 1, rel: 0, origin: location.origin },
        events: {
          onReady: () => {
            if (destroyed || !player) return;
            ready = true;
            player.setPlaybackRate(pending.rate);
            player.seekTo(pending.time, true);
            if (pending.playing) player.playVideo();
            else onStatus("paused");
          },
          onStateChange: ({ data }) => {
            if (data === 1) started = true;
            const status = YOUTUBE_STATUS[data];
            if (status && !destroyed) onStatus(status);
          },
          onError: () => onStatus("error"),
        },
      });
    },
    () => {
      if (!destroyed) onStatus("error");
    },
  );

  return {
    play: () => {
      pending.playing = true;
      if (ready) player?.playVideo();
    },
    pause: () => {
      pending.playing = false;
      if (ready) player?.pauseVideo();
    },
    seek: (seconds) => {
      pending.time = seconds;
      if (ready) player?.seekTo(seconds, true);
    },
    setRate: (next) => {
      pending.rate = next;
      if (ready) player?.setPlaybackRate(next);
    },
    // Until playback starts the player reports 0 instead of the seek target.
    getTime: () => (started && player ? player.getCurrentTime() : pending.time),
    destroy: () => {
      destroyed = true;
      player?.destroy();
      container.replaceChildren();
    },
  };
}
