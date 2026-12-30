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
