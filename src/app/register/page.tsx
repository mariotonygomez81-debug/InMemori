import { AuthForm } from "@/components/auth/AuthForm";

export default function RegisterPage({ searchParams }: { searchParams: { preview?: string } }) {
  const previewId = searchParams.preview && /^[0-9a-f-]{36}$/i.test(searchParams.preview) ? searchParams.preview : undefined;
  return <main className="grid min-h-screen place-items-center px-5 py-12"><AuthForm mode="register" previewId={previewId} /></main>;
}
