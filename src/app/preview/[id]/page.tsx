import { AnonymousPreview } from "@/components/memorials/AnonymousPreview";

export default function PreviewPage({ params }: { params: { id: string } }) {
  return <AnonymousPreview id={params.id} />;
}
