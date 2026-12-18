import { z } from "zod";
export const renderAudioOptionsSchema = z.object({
  voice_id: z.enum(["es-AR-ElenaNeural", "es-AR-TomasNeural"]),
  include_narration: z.boolean(),
  music_track: z.enum(["none", "default_instrumental"]),
}).strict();
export type RenderAudioOptions = z.infer<typeof renderAudioOptionsSchema>;
export const DEFAULT_RENDER_AUDIO_OPTIONS: RenderAudioOptions = {
  voice_id: "es-AR-ElenaNeural", include_narration: true, music_track: "none",
};
