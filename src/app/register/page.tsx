import { AuthForm } from "@/components/auth/AuthForm";

function safeContinuationPath(value?: string): string | undefined {
  if (!value) return undefined;
  if (/^\/checkout\/(esencial|homenaje|legado)$/.test(value)) return value;
  return /^\/partner\/claim\?token=[a-f0-9]{64}$/.test(value) ? value : undefined;
}

export default function RegisterPage({ searchParams }: { searchParams: { preview?: string; next?: string } }) {
  const previewId = searchParams.preview && /^[0-9a-f-]{36}$/i.test(searchParams.preview) ? searchParams.preview : undefined;
  const nextPath = previewId ? undefined : safeContinuationPath(searchParams.next);
  return <main className="grid min-h-screen place-items-center px-5 py-12"><AuthForm mode="register" previewId={previewId} nextPath={nextPath} /></main>;
}
