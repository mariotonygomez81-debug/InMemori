import { getRuntimeEnv } from "@/lib/runtime-env";

/** Fail closed until migration 042 and the private bucket are explicitly provisioned. */
export function isMemorialAudioFeatureEnabled(): boolean {
  return getRuntimeEnv("INMEMORI_MEMORIAL_AUDIO_ENABLED") === "true" &&
    getRuntimeEnv("INMEMORI_MEMORIAL_AUDIO_STORAGE_READY") === "true";
}
