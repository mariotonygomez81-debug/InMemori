import { redirect } from "next/navigation";
import Link from "next/link";
import { InMemoriLogo } from "@/components/brand/InMemoriLogo";
import { LogoutButton } from "@/components/auth/LogoutButton";
import { AdminConsole } from "@/components/admin/AdminConsole";
import { getAdminContext } from "@/lib/admin/server";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function AdminPage({ searchParams }: { searchParams: Promise<{ section?: string }> }) {
  const context = await getAdminContext();
  const params = await searchParams;
  if (!context) redirect("/dashboard");
  const availableSections = context.access.scope === "global"
    ? ["overview","orders","memorials","moderation","support","commissions","videos","tools","users","access","audit","render-review","plans","privacy"]
    : ["overview","orders","memorials","moderation","support","commissions","videos","tools"];
  const initialTab = availableSections.includes(params.section ?? "") ? params.section! : "overview";
  return <main className="inmemori-admin-page min-h-screen bg-[#F2EEE6] text-[#17232B]">
    <header className="mx-auto flex max-w-7xl items-center justify-between border-b border-[#17232B]/10 bg-[#FAF9F6]/95 px-5 py-5 sm:px-8">
      <Link href="/"><InMemoriLogo /></Link><div className="flex items-center gap-4"><Link href="/dashboard" className="text-sm font-semibold hover:underline">Mi espacio</Link><LogoutButton /></div>
    </header>
    <section className="mx-auto max-w-7xl px-5 pb-16 sm:px-8">
      <AdminConsole accessScope={context.access.scope} currentUserId={context.user.id} initialTab={initialTab as "overview"|"orders"|"memorials"|"commissions"|"videos"|"users"|"access"|"audit"|"render-review"|"plans"|"moderation"|"support"|"privacy"|"tools"} />
    </section>
  </main>;
}
