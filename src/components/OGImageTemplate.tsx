import React from "react";
import type { RenderFunctionInput } from "astro-opengraph-images";
import { VOICE_HEIGHT } from "../utils/conversation";
import { splitTitleWords } from "../utils/titleWords";

const PAGE_PADDING = 72;
const WIDTH = 1200 - PAGE_PADDING * 2;
const MAP_HEIGHT = 150;

// Satori does not know the CSS variables of the site.
const INK = "#0c0a09";
const MUTED = "#79716b";
const OTHERS = "#bbb7b4";

/** The voice map of the page, stretched to the width of the image. */
function VoiceMapImage({ document }: { document: Document }) {
  const svg = document.querySelector(".voice svg");
  const columns = Number(svg?.getAttribute("viewBox")?.split(" ")[2]);
  if (!svg || !columns) return null;

  const scaleX = WIDTH / columns;
  const scaleY = MAP_HEIGHT / VOICE_HEIGHT;
  // Satori cannot keep a stroke even while stretching, so scale the numbers.
  const scaled = (selector: string) =>
    (svg.querySelector(selector)?.getAttribute("d") ?? "").replace(
      /M([\d.]+) ([\d.]+)v(-?[\d.]+)/g,
      (_, x, y, length) => `M${x * scaleX} ${y * scaleY}v${length * scaleY}`,
    );

  return (
    <svg
      width={WIDTH}
      height={MAP_HEIGHT}
      viewBox={`0 0 ${WIDTH} ${MAP_HEIGHT}`}
      fill="none"
      strokeLinecap="round"
      strokeWidth={scaleX * 0.56}
    >
      <path d={scaled(".voice-others")} stroke={OTHERS} />
      <path d={scaled(".voice-legislator")} stroke={INK} />
    </svg>
  );
}

function titleSize(title: string): number {
  // Latin letters take about half the room of a Chinese character.
  const length = title.replace(/[\x20-\x7e]{2}/g, "一").length;
  if (length <= 12) return 88;
  if (length <= 26) return 72;
  if (length <= 42) return 60;
  return 48;
}

export default async function OGImageTemplate({
  title,
  document,
}: RenderFunctionInput): Promise<React.ReactNode> {
  const heading = document.querySelector("h1")?.textContent?.trim() || title;
  const date = document.querySelector("header time")?.textContent?.trim();

  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        boxSizing: "border-box",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        padding: `60px ${PAGE_PADDING}px 64px`,
        background: "#ffffff",
        color: INK,
        fontFamily: '"Noto Sans TC"',
      }}
    >
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          fontSize: 28,
        }}
      >
        <div style={{ fontWeight: 700 }}>TransPal</div>
        <div style={{ color: MUTED }}>{date ?? ""}</div>
      </div>
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          fontSize: titleSize(heading),
          fontWeight: 700,
          lineHeight: 1.3,
          letterSpacing: "-0.02em",
        }}
      >
        {splitTitleWords(heading).map((word, i) => (
          <span key={i} style={{ whiteSpace: "pre" }}>
            {word}
          </span>
        ))}
      </div>
      <VoiceMapImage document={document} />
    </div>
  );
}
