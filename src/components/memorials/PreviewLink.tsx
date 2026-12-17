import Link from "next/link";

export function PreviewLink({ memorialId }: { memorialId: string }) {
  return <Link href={`/dashboard/memorials/${memorialId}/preview`} className="inline-flex items-center justify-center rounded-full bg-[#0F172A] px-5 py-3 text-sm font-semibold text-white transition hover:bg-slate-800">Ver vista previa</Link>;
}
