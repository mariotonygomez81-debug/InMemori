/** Validación inmediata de la selección antes de crear el borrador. */
export function validatePreviewPhotoSelection(files: readonly Pick<File, "type" | "size">[]): string | null {
  if (files.length > 3) return "Podés cargar hasta 3 fotografías.";
  for (const file of files) {
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      return "Elegí fotografías en formato JPG, PNG o WebP.";
    }
    if (file.size === 0) return "Una de las fotografías está vacía. Elegí otro archivo.";
    if (file.size > 5 * 1024 * 1024) return "Cada fotografía debe pesar como máximo 5 MB.";
  }
  return null;
}

/** Devuelve una nueva selección en el orden en que se cargarán las fotos. */
export function movePreviewPhoto<T>(files: readonly T[], index: number, destination: number): T[] {
  const result = [...files];
  if (!Number.isInteger(index) || !Number.isInteger(destination) ||
      index < 0 || destination < 0 || index >= result.length || destination >= result.length) return result;
  const [file] = result.splice(index, 1);
  result.splice(destination, 0, file);
  return result;
}
