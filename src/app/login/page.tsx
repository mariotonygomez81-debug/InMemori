import { AuthExperienceShell } from "@/components/auth/AuthExperienceShell";
import { AuthForm } from "@/components/auth/AuthForm";

function safeContinuationPath(value?: string): string | undefined {
  if (!value) return undefined;
  if (/^\/checkout\/(esencial|homenaje|legado)$/.test(value)) return value;
  if (/^\/dashboard\?universe=(pets|living)$/.test(value)) return value;
  if (/^\/m\/[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value)) return value;
  return /^\/partner\/claim\?token=[a-f0-9]{64}$/.test(value) ? value : undefined;
}

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ preview?: string; next?: string }> }) {
  const resolvedSearchParams = await searchParams;
  const previewId = resolvedSearchParams.preview && /^[0-9a-f-]{36}$/i.test(resolvedSearchParams.preview) ? resolvedSearchParams.preview : undefined;
  const nextPath = previewId ? undefined : safeContinuationPath(resolvedSearchParams.next);
  return <AuthExperienceShell><AuthForm mode="login" previewId={previewId} nextPath={nextPath} /></AuthExperienceShell>;
}
