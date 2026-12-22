import { PreviewClaimClient } from "./PreviewClaimClient";

export default async function PreviewClaimPage({ searchParams }: { searchParams: Promise<{ id?: string }> }) {\n  const resolvedSearchParams = await searchParams;
  const id = resolvedSearchParams.id && /^[0-9a-f-]{36}$/i.test(resolvedSearchParams.id) ? resolvedSearchParams.id : null;
  return <PreviewClaimClient id={id} />;
}
