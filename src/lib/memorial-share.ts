export type MemorialSharePlatform = {
  share?: (data: ShareData) => Promise<void>;
  clipboard?: { writeText: (text: string) => Promise<void> };
};

export type MemorialShareResult = "shared" | "copied" | "cancelled" | "manual";

function isAbortError(error: unknown): boolean {
  return Boolean(error && typeof error === "object" && "name" in error && error.name === "AbortError");
}

export async function shareMemorialLink(
  url: string,
  title: string,
  platform: MemorialSharePlatform,
  shareLabel: "homenaje" | "historia" = "homenaje"
): Promise<MemorialShareResult> {
  if (platform.share) {
    try {
      const capitalizedLabel = shareLabel === "homenaje" ? "Homenaje" : "Historia";
      const article = shareLabel === "homenaje" ? "este" : "esta";
      await platform.share({ title: `${capitalizedLabel} de ${title}`, text: `Compartí ${article} ${shareLabel} de InMemori.`, url });
      return "shared";
    } catch (error) {
      if (isAbortError(error)) return "cancelled";
    }
  }

  if (platform.clipboard?.writeText) {
    try {
      await platform.clipboard.writeText(url);
      return "copied";
    } catch {
      // Clipboard can be unavailable outside a secure browser context.
    }
  }

  return "manual";
}

export async function copyMemorialLink(
  url: string,
  platform: MemorialSharePlatform
): Promise<boolean> {
  if (!platform.clipboard?.writeText) return false;
  try {
    await platform.clipboard.writeText(url);
    return true;
  } catch {
    return false;
  }
}
