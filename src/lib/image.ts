/** Recorta a foto em quadrado e reduz para JPEG pequeno antes de enviar. */
export async function squareJpeg(file: File, size = 320): Promise<Blob> {
  if (!file.type.startsWith("image/")) throw new Error("Escolha um arquivo de imagem.");
  if (file.size > 12 * 1024 * 1024) throw new Error("A foto é grande demais (máximo de 12 MB).");
  const bitmap = await createImageBitmap(file).catch(() => {
    throw new Error("Não foi possível abrir essa imagem.");
  });
  const side = Math.min(bitmap.width, bitmap.height);
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Não foi possível preparar a foto.");
  ctx.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, size, size);
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("Não foi possível preparar a foto."))),
      "image/jpeg",
      0.86,
    );
  });
}
