import { AuthExperienceShell } from "@/components/auth/AuthExperienceShell";
import { AuthForm } from "@/components/auth/AuthForm";

function safeContinuationPath(value?: string): string | undefined {
  if (!value) return undefined;
  if (/^\/checkout\/(esencial|homenaje|legado)$/.test(value)) return value;
  if (/^\/m\/[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value)) return value;
  return /^\/partner\/claim\?token=[a-f0-9]{64}$/.test(value) ? value : undefined;
}

export default function LoginPage({ searchParams }: { searchParams: { preview?: string; next?: string } }) {
  const previewId = searchParams.preview && /^[0-9a-f-]{36}$/i.test(searchParams.preview) ? searchParams.preview : undefined;
  const nextPath = previewId ? undefined : safeContinuationPath(searchParams.next);
  return <AuthExperienceShell><AuthForm mode="login" previewId={previewId} nextPath={nextPath} /></AuthExperienceShell>;
}
