import { AnonymousPreview } from "@/components/memorials/AnonymousPreview";

export default async function PreviewPage({ params }: { params: Promise<{ id: string }> }) {\n  const { id } = await params;
  return <AnonymousPreview id={id} />;
}
