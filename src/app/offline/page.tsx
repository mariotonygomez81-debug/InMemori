import Link from "next/link";
import OfflineLibrary from "@/components/memorials/OfflineLibrary";

export const metadata = {
  title: "Biblioteca sin conexión | InMemori",
  description: "Consultá los homenajes públicos que guardaste en este dispositivo."
};

export default function OfflineLibraryPage() {
  return (
    <main className="min-h-screen bg-[#FAF9F6] px-5 py-8 text-[#0F172A] sm:py-12">
      <div className="mx-auto max-w-3xl">
        <header className="border-b border-slate-200 pb-5">
          <Link href="/" className="font-display text-lg font-semibold">InMemori</Link>
          <p className="mt-4 text-xs font-bold uppercase tracking-[0.18em] text-amber-700">Cementerio sin conexión</p>
          <h1 className="mt-2 font-display text-3xl font-semibold sm:text-4xl">Biblioteca sin conexión</h1>
          <p className="mt-3 max-w-2xl text-sm leading-6 text-slate-600">Encontrá y abrí los homenajes públicos que guardaste voluntariamente en este dispositivo.</p>
        </header>
        <OfflineLibrary />
        <footer className="mt-10 border-t border-slate-200 pt-5 text-center text-xs text-slate-500">
          <Link href="/" className="font-semibold text-slate-700 underline underline-offset-4">Volver a InMemori</Link>
        </footer>
      </div>
    </main>
  );
}
