import { PreviewClaimClient } from "./PreviewClaimClient";

export default function PreviewClaimPage({ searchParams }: { searchParams: { id?: string } }) {
  const id = searchParams.id && /^[0-9a-f-]{36}$/i.test(searchParams.id) ? searchParams.id : null;
  return <PreviewClaimClient id={id} />;
}
