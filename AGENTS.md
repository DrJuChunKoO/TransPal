# TransPal

A static site of transcripts of conversations and hearings with legislator 葛如鈞, at transpal.juchunko.com. Astro builds the pages, React runs the interactive parts, and a Cloudflare Worker (`src/worker/index.ts`) serves the build and the chat API. Site text is Taiwanese Traditional Chinese (台灣繁體中文).

This file lists what the code does not tell you. `README.md` and `src/test/README.md` are partly out of date, so trust `package.json` over them.

## Commands

Use pnpm.

| Task                    | Command                                                    |
| ----------------------- | ---------------------------------------------------------- |
| Type check              | `pnpm run check`                                           |
| All tests, once         | `pnpm exec vitest run` (`pnpm run test` can stay in watch) |
| One test file           | `pnpm exec vitest run src/utils/speeches.test.ts`          |
| Format changed files    | `pnpm exec prettier --write <files>`                       |
| Dev server              | `pnpm run dev`                                             |
| Build                   | `pnpm run build`                                           |
| Site with the Worker    | `pnpm run build`, then `pnpm run preview:worker`           |
| Refresh the search data | `pnpm run generate-data`                                   |
| Refresh playback cues   | `pnpm run generate-cues` (see Recordings)                  |

- Search reads `public/search-data.json`, which is generated and git-ignored. `build` creates it, `dev` does not.
- The chat only works through the Worker, and needs `OPENROUTER_API_KEY` in `.dev.vars`. It reads transcripts from the `main` branch on GitHub, not from your working copy.
- `pnpm run deploy` publishes to production. Run it only when asked.

## Before you finish

- Run the type check and the tests. The Worker has `@ts-nocheck`, so the type check does not cover it.
- For page, style or share image changes, run the build too. For visual changes, look at the page at phone and desktop width, in light and dark mode.
- Format only the files you changed. Some existing files are not formatted, and reformatting them hides the real change.
- Write commit messages as [Conventional Commits](https://www.conventionalcommits.org/en/v1.0.0/), such as `fix(speeches): correct speaker labels`.

## Transcripts

`public/speeches/<name>.json` is the source of the content. The file name is the page URL and may only contain `a-z A-Z 0-9 - _ .`.

- **These are records of what real people said.** Fix clear transcription errors only. Do not paraphrase, polish or fill gaps. If the right words are uncertain, leave the text and report it.
- **Names and terms:** check `docs/transcript-glossary.md` before correcting them. `docs/asr-context.md` has the prompts for transcribing new recordings.
- **Reading:** many files are one very long line. Query them with `jq` or a script instead of printing them.
- **Editing:** change the `content` items and keep the file's existing formatting, so that the diff stays small. Pages do not use `raw`.
- **Item `id`:** keep it, and keep it unique within the file. Search results, shared links, the voice map and playback cues all point to it.
- **AI notice:** every page already says that AI transcribed the text and may have misheard, so do not repeat it in `info.description`. Set `info.aiTranscribed` to `false` when the text has another source, such as the 立法院公報.
- **Avatars:** `public/avatars/<speaker>.jpg` must match the `speaker` value exactly.

## Recordings

`src/data/recordings/<name>.json` holds the audio source and the time of every phrase. A page shows the player only when this file exists.

- **Do not edit these files by hand.** `scripts/generate-recording-cues.mjs` writes them. It needs `ffprobe` and the local `recordings/` folder, which is not in git.
- **After editing a transcript that has a recording,** run `pnpm run generate-cues`. If `recordings/` is missing, say that the cues were not updated. Until they are, an item whose number of phrases changed is highlighted as a whole.
- **Do not use `start` and `end` from the transcripts for playback.** Some are wrong.
- **YouTube:** the owner must allow embedding. Videos that do not are listed in `NOT_EMBEDDABLE` in the script.

## Code

- Use Astro components for static parts and React for interactive ones. A React component only runs in the browser when the Astro page gives it a `client:*` directive. `"use client"` has no effect here.
- Log errors with `logError` from `src/utils/errorHandler.ts`.
- Put types that several files use in `src/types/`.
- Animate React components with `motion/react`.
- Astro turns line breaks between tags into spaces, which show up between Chinese characters. Build such text as one string, as `TimedText.astro` does.

### shadcn/ui

Components in `src/components/ui/` use **Base UI**, not Radix, with the `base-rhea` style.

- Add one with `pnpm dlx shadcn@latest add <component> -c .`. Without `-c .` the CLI takes the repo for a monorepo root.
- Then replace its `lucide-react` imports, because that package is not installed: `import LucideArrowDown from "~icons/lucide/arrow-down"`. All icons use this form.
- Use `render={<button />}` for a custom trigger, not `asChild`. State attributes are Base UI's, such as `data-panel-open` and `data-starting-style`.

## Design

The site shares its look with juchunko.com: TikTok Sans with Noto Sans TC, warm stone neutrals, pill buttons, hairline borders, and few words. The theme and custom utilities are in `src/styles/global.css`.

- **Colour:** use semantic tokens for neutrals (`bg-background`, `text-muted-foreground`, `border-border`). They follow dark mode, so neutrals never need `dark:`. Blue for links and info, amber for warnings and green for success are raw Tailwind colours on purpose, because `primary` is near-black. Leave the speaker palette in `Avatar.astro` alone.
- **Layout:** wrap a page in `page`. Use `split` for rows with "when" or "who" in the narrow left column and the content in the wide one. Use `halo` for the hover and focus outline of links and buttons, and `prose-tight` for markdown in narrow places such as chat bubbles.
- **Type size:** the body is `text-sm`. Use `text-xs` for dates and side information, `text-base` for section headings, and larger sizes only for page titles and the featured conversation. Markdown uses `prose-sm`. Keep the search field at 16px on phones, because iOS zooms in on smaller fields.
- **Icons:** never put opacity on a stroke icon, because overlapping strokes get darker. Use an opaque colour token.
- **Titles:** render conversation titles with `TitleText.astro`, so that Chinese words do not break across lines.
- **Paragraphs:** `flowParagraphs()` joins short transcript items into paragraphs. Every item must keep its own `id` in the page.
- **Voice map:** the bars that show who speaks when. 葛如鈞 goes up, everyone else goes down, and every bar stands for the same amount of text. On a conversation page it stands upright on the right from `lg` up, with 葛如鈞 on the left, and lies in the header on narrower screens. The logic is in `src/utils/conversation.ts`. Use `VoiceStrip.astro` for a static strip and `VoiceMap.tsx` for a clickable one. Share images read the map from the built page, so keep the class names `voice`, `voice-legislator` and `voice-others`.
