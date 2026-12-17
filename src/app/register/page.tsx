import { AuthForm } from "@/components/auth/AuthForm";

function safeCheckoutPath(value?: string): string | undefined {
  return value && /^\/checkout\/(esencial|homenaje|legado)$/.test(value) ? value : undefined;
}

export default function RegisterPage({ searchParams }: { searchParams: { preview?: string; next?: string } }) {
  const previewId = searchParams.preview && /^[0-9a-f-]{36}$/i.test(searchParams.preview) ? searchParams.preview : undefined;
  const nextPath = previewId ? undefined : safeCheckoutPath(searchParams.next);
  return <main className="grid min-h-screen place-items-center px-5 py-12"><AuthForm mode="register" previewId={previewId} nextPath={nextPath} /></main>;
}
