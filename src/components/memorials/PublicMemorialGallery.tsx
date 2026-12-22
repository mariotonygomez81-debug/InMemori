"use client";

import Image from "next/image";
import { useCallback, useEffect, useState } from "react";

type Photo = { path: string; url: string };

export default function PublicMemorialGallery({ photos, memorialName, isPet = false }: { photos: Photo[]; memorialName: string; isPet?: boolean }) {
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const close = useCallback(() => setActiveIndex(null), []);
  const previous = useCallback(() => {
    setActiveIndex(current => current === null ? null : (current - 1 + photos.length) % photos.length);
  }, [photos.length]);
  const next = useCallback(() => {
    setActiveIndex(current => current === null ? null : (current + 1) % photos.length);
  }, [photos.length]);

  useEffect(() => {
    if (activeIndex === null) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") close();
      if (event.key === "ArrowLeft") previous();
      if (event.key === "ArrowRight") next();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [activeIndex, close, next, previous]);

  if (photos.length === 0) return null;

  return (
    <>
      <section className="mt-12" aria-labelledby="memory-gallery-title">
        <div className="mb-5 flex flex-wrap items-end justify-between gap-3 border-b border-[#17232B]/10 pb-4">
          <div><p className="text-[10px] font-extrabold uppercase tracking-[.22em] text-[#A66B4B]">{isPet ? "Momentos de su mundo" : "Fragmentos de una historia"}</p><h2 id="memory-gallery-title" className="mt-2 font-display text-3xl font-medium tracking-tight text-[#17232B]">{isPet ? "Su álbum de aventuras" : "Una vida en imágenes"}</h2></div>
          <span className="rounded-full border border-[#17232B]/10 bg-[#FAF9F6] px-3 py-2 text-xs font-semibold text-[#59636A]">{photos.length} {photos.length === 1 ? "fotografía" : "fotografías"}</span>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {photos.map((photo, index) => (
            <button key={photo.path} type="button" onClick={() => setActiveIndex(index)}
              aria-label={`Ampliar fotografía ${index + 1} de ${photos.length} de ${memorialName}`}
              className="group overflow-hidden rounded-[1.75rem] border border-[#17232B]/10 bg-[#FAF9F6] text-left shadow-[0_20px_55px_-38px_rgba(23,35,43,.65)] transition duration-500 hover:-translate-y-1 hover:shadow-[0_28px_65px_-38px_rgba(23,35,43,.65)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#A66B4B]">
              <Image src={photo.url} alt={`Recuerdo ${index + 1} de ${memorialName}`} width={900} height={900}
                unoptimized className="aspect-[4/5] w-full object-cover transition duration-700 group-hover:scale-[1.045]" priority={index === 0} />
            </button>
          ))}
        </div>
      </section>

      {activeIndex !== null && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-[#17232B]/[.97] p-3 sm:p-8"
          role="dialog" aria-modal="true" aria-label={`${isPet ? "Álbum de" : "Galería de"} ${memorialName}`} onClick={close}>
          <div className="relative flex max-h-full w-full max-w-5xl flex-col items-center" onClick={event => event.stopPropagation()}>
            <div className="mb-3 flex w-full items-center justify-between gap-3 text-white">
              <p className="text-sm font-medium" aria-live="polite">{activeIndex + 1} de {photos.length} · {memorialName}</p>
              <button type="button" onClick={close} autoFocus aria-label="Cerrar galería"
                className="grid min-h-11 min-w-11 place-items-center rounded-full border border-white/40 text-2xl hover:bg-white/10">×</button>
            </div>
            <div className="relative flex min-h-0 w-full flex-1 items-center justify-center">
              <button type="button" onClick={previous} aria-label="Fotografía anterior"
                className="absolute left-0 z-10 grid min-h-11 min-w-11 place-items-center rounded-full bg-black/60 text-3xl text-white hover:bg-black/80">‹</button>
              <Image src={photos[activeIndex].url} alt={`Recuerdo ${activeIndex + 1} de ${memorialName}`} width={1600} height={1200}
                unoptimized className="max-h-[78vh] w-auto max-w-[calc(100%-6rem)] rounded-lg object-contain" />
              <button type="button" onClick={next} aria-label="Fotografía siguiente"
                className="absolute right-0 z-10 grid min-h-11 min-w-11 place-items-center rounded-full bg-black/60 text-3xl text-white hover:bg-black/80">›</button>
            </div>
            <p className="mt-3 text-center text-xs text-white/75">Usá las flechas del teclado o los controles para recorrer las fotografías.</p>
          </div>
        </div>
      )}
    </>
  );
}
