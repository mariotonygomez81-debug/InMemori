import { z } from "zod";

export const visualStyleSchema = z.enum(["auto", "delicate", "warm", "classic"]);
export type VisualStyle = z.infer<typeof visualStyleSchema>;

const sharedAudioOptions = {
  visual_style: visualStyleSchema.optional(),
  new_version: z.boolean().optional(),
  voice_id: z.enum(["es-AR-ElenaNeural", "es-AR-TomasNeural"]),
  include_narration: z.boolean(),
};

export const renderAudioOptionsSchema = z.union([
  z.object({ ...sharedAudioOptions, music_track: z.literal("none") }).strict(),
  z.object({ ...sharedAudioOptions, music_track: z.literal("default_instrumental") }).strict(),
  z.object({ ...sharedAudioOptions, music_track: z.literal("memorial_track"), music_track_id: z.string().uuid() }).strict(),
]);
export type RenderAudioOptions = z.infer<typeof renderAudioOptionsSchema>;
export const DEFAULT_RENDER_AUDIO_OPTIONS: RenderAudioOptions = {
  voice_id: "es-AR-ElenaNeural", include_narration: true, music_track: "none",
};
