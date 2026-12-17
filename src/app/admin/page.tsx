import { redirect } from "next/navigation";
import Link from "next/link";
import { InMemoriLogo } from "@/components/brand/InMemoriLogo";
import { LogoutButton } from "@/components/auth/LogoutButton";
import { AdminConsole } from "@/components/admin/AdminConsole";
import { getAdminContext } from "@/lib/admin/server";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function AdminPage() {
  const context = await getAdminContext();
  if (!context) redirect("/dashboard");
  return <main className="min-h-screen bg-[#FAF9F6]">
    <header className="mx-auto flex max-w-7xl items-center justify-between px-5 py-5 sm:px-8">
      <Link href="/"><InMemoriLogo /></Link><div className="flex items-center gap-4"><Link href="/dashboard" className="text-sm font-semibold hover:underline">Mi espacio</Link><LogoutButton /></div>
    </header>
    <section className="mx-auto max-w-7xl px-5 pb-16 sm:px-8">
      <AdminConsole accessLevel={context.access.access_level} currentUserId={context.user.id} />
    </section>
  </main>;
}
