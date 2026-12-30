"use client";

import { useState } from "react";
import VoiceMap from "@/components/VoiceMap";
import type { MapColumn } from "@/utils/conversation";

interface FeaturedConversationProps {
  href: string;
  columns: MapColumn[];
  /** Column quoted until the reader moves along the map. */
  initial: number;
}

/** A quote from the conversation above its map; moving along changes it. */
export default function FeaturedConversation({
  href,
  columns,
  initial,
}: FeaturedConversationProps) {
  const [active, setActive] = useState<number | null>(null);
  const quoted = columns[active ?? initial];

  return (
    <>
      <a
        href={`${href}#${quoted.id}`}
        className="halo block rounded-lg"
        aria-label={`前往這段發言：${quoted.text}`}
      >
        <span className="text-muted-foreground text-sm font-medium">
          {quoted.speaker}
        </span>
        <span className="mt-2 line-clamp-3 h-[4.2em] text-xl leading-[1.4] font-medium text-balance sm:line-clamp-2 sm:h-[2.8em] sm:text-2xl sm:leading-[1.4]">
          {quoted.text}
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
