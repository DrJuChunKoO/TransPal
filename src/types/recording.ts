import { z } from "zod";

/** Start and end of a highlighted range, in seconds. */
const cueSchema = z.tuple([z.number(), z.number()]);

export const recordingSourceSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("audio"),
    url: z.url(),
    mimeType: z.enum(["audio/mp4", "audio/mpeg"]),
  }),
  z.object({ kind: z.literal("youtube"), videoId: z.string().min(1) }),
]);

export const recordingSchema = z.object({
  source: recordingSourceSchema,
  duration: z.number().positive(),
  /**
   * Cues by speech item id. One entry per phrase (see `splitPhrases`), or a
   * single entry covering the whole item. `null` means the phrase could not be
   * found in the recording.
   */
  cues: z.record(z.string(), z.array(cueSchema.nullable())),
});

export type Cue = z.infer<typeof cueSchema>;
export type RecordingSource = z.infer<typeof recordingSourceSchema>;
export type Recording = z.infer<typeof recordingSchema>;
