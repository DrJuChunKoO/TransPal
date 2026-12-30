import React from "react";
import type { RenderFunctionInput } from "astro-takumi";
import { splitTitleWords } from "../utils/titleWords";

const PAGE_PADDING = 72;
const WIDTH = 1200 - PAGE_PADDING * 2;
const MAP_HEIGHT = 150;

// The renderer does not load the stylesheet of the site.
const INK = "#0c0a09";
const MUTED = "#79716b";
const OTHERS = "#bbb7b4";

/** The voice map of the page, stretched to the width of the image. */
function VoiceMapImage({ document }: { document: Document }) {
  const svg = document.querySelector(".voice svg");
  const viewBox = svg?.getAttribute("viewBox");
  const columns = Number(viewBox?.split(" ")[2]);
  if (!svg || !viewBox || !columns) return null;

  const bars = (selector: string, stroke: string) => (
    <path
      d={svg.querySelector(selector)?.getAttribute("d") ?? ""}
      stroke={stroke}
      vectorEffect="non-scaling-stroke"
    />
  );

  return (
    <svg
      width={WIDTH}
      height={MAP_HEIGHT}
      viewBox={viewBox}
      preserveAspectRatio="none"
      fill="none"
      strokeLinecap="round"
      strokeWidth={(WIDTH / columns) * 0.56}
    >
      {bars(".voice-others", OTHERS)}
      {bars(".voice-legislator", INK)}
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
          fontSize: titleSize(heading),
          fontWeight: 700,
          lineHeight: 1.3,
          letterSpacing: "-0.02em",
          // Zero-width spaces let the title wrap between words only.
          wordBreak: "keep-all",
          textWrap: "pretty",
        }}
      >
        {splitTitleWords(heading).join("\u200b")}
      </div>
      <VoiceMapImage document={document} />
    </div>
  );
}
