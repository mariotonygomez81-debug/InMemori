"use client";

import { useEffect, useState } from "react";

export function PreviewPhotoOrganizer({ files, canReorder, onMove }: {
  files: readonly File[];
  canReorder: boolean;
  onMove: (index: number, destination: number) => void;
}) {
  const [previews, setPreviews] = useState<{ files: readonly File[]; urls: string[] } | null>(null);

  useEffect(() => {
    const urls = files.map(file => URL.createObjectURL(file));
    setPreviews({ files, urls });
    return () => urls.forEach(url => URL.revokeObjectURL(url));
  }, [files]);

  return <section aria-label="Orden de las fotografías" className="space-y-3 rounded-2xl border border-slate/15 bg-alabaster p-4">
    <div>
      <h3 className="font-semibold text-slate">Revisá tus fotografías</h3>
      <p className="mt-1 text-sm text-slate/70">{canReorder ? "Ordenalas antes de crear la vista previa." : "El orden se conserva mientras se completa el borrador."}</p>
    </div>
    <ol className="space-y-2">
      {files.map((file, index) => <li key={index} className="flex flex-wrap items-center gap-3 rounded-xl bg-white p-2">
        {previews?.files === files && <img src={previews.urls[index]} alt="" className="h-14 w-14 rounded-lg object-cover" />}
        <div className="min-w-0 flex-1">
          <p className="break-all text-sm font-medium text-slate">{index + 1}. {file.name}</p>
        </div>
        <div className="flex gap-1">
          <button type="button" aria-label={`Mover foto ${index + 1} hacia arriba`} disabled={!canReorder || index === 0} onClick={() => onMove(index, index - 1)} className="rounded-lg border border-slate/20 px-3 py-2 text-slate disabled:opacity-35">↑</button>
          <button type="button" aria-label={`Mover foto ${index + 1} hacia abajo`} disabled={!canReorder || index === files.length - 1} onClick={() => onMove(index, index + 1)} className="rounded-lg border border-slate/20 px-3 py-2 text-slate disabled:opacity-35">↓</button>
        </div>
      </li>)}
    </ol>
  </section>;
}
