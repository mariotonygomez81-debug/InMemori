import { getRuntimeEnv } from "@/lib/runtime-env";

/**
 * Release latch remains false until a separately authorized change confirms
 * migration 042 and the private bucket are provisioned and ready.
 */
const MEMORIAL_AUDIO_INFRASTRUCTURE_RELEASED = false;
export function isMemorialAudioFeatureEnabled(): boolean {
  return MEMORIAL_AUDIO_INFRASTRUCTURE_RELEASED &&
    getRuntimeEnv("INMEMORI_MEMORIAL_AUDIO_ENABLED") === "true" &&
    getRuntimeEnv("INMEMORI_MEMORIAL_AUDIO_STORAGE_READY") === "true";
}
