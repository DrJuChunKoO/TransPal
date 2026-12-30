"use client";

import { Fragment, useState } from "react";
import VoiceMap from "@/components/VoiceMap";
import LucideArrowRight from "~icons/lucide/arrow-right";
import type { MapColumn } from "@/utils/conversation";
import { splitTitleWords } from "@/utils/titleWords";

interface FeaturedConversationProps {
  href: string;
  columns: MapColumn[];
  /** Column quoted until the reader moves along the map. */
  initial: number;
  /**
   * That quote in words. Split at build time, because browsers may split words
   * differently and the first render has to match the HTML.
   */
  initialWords: string[];
}

/** A quote from the conversation above its map; moving along changes it. */
export default function FeaturedConversation({
  href,
  columns,
  initial,
  initialWords,
}: FeaturedConversationProps) {
  const [active, setActive] = useState<number | null>(null);
  const quoted = columns[active ?? initial];
  const words = active === null ? initialWords : splitTitleWords(quoted.text);

  return (
    <>
      <a
        href={`${href}#${quoted.id}`}
        className="halo group block rounded-lg"
        aria-label={`前往這段發言：${quoted.text}`}
      >
        <span className="text-muted-foreground group-hover:text-foreground flex items-center gap-1 text-xs font-medium transition-colors">
          {quoted.speaker}
          <LucideArrowRight className="size-3.5" />
        </span>
        <span className="mt-2 line-clamp-3 h-[4.2em] text-base leading-[1.4] font-medium text-balance wrap-anywhere break-keep sm:line-clamp-2 sm:h-[2.8em] sm:text-lg sm:leading-[1.4]">
          {words.map((word, i) => (
            <Fragment key={i}>
              {word}
              <wbr />
            </Fragment>
          ))}
        </span>
      </a>
      <VoiceMap
        columns={columns}
        active={active ?? initial}
        onActive={setActive}
        onPick={(index) => {
          window.location.href = `${href}#${columns[index].id}`;
        }}
        className="voice-draw mt-6 h-24 sm:h-36"
      />
    </>
  );
}
