// LE TIRAGE DU MARCHÉ DE NOËL — réduction de la photo dans le navigateur (JPEG, 900 px maximum, moins de 1,5 Mo).
import { fitWithin, PHOTO_MAX_BYTES, PHOTO_MAX_SIDE } from "./mdn";

export type PreparedPhoto = {
  base64: string;
  bytes: number;
  previewUrl: string;
  width: number;
  height: number;
};

function loadImage(
  file: Blob,
): Promise<{ img: CanvasImageSource; width: number; height: number; close: () => void }> {
  if (typeof createImageBitmap === "function") {
    // imageOrientation « from-image » : la photo prise en portrait reste droite.
    return createImageBitmap(file, { imageOrientation: "from-image" }).then((bmp) => ({
      img: bmp,
      width: bmp.width,
      height: bmp.height,
      close: () => bmp.close(),
    }));
  }
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () =>
      resolve({
        img,
        width: img.naturalWidth,
        height: img.naturalHeight,
        close: () => URL.revokeObjectURL(url),
      });
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Image illisible"));
    };
    img.src = url;
  });
}

const toBlob = (canvas: HTMLCanvasElement, quality: number) =>
  new Promise<Blob | null>((resolve) => canvas.toBlob((b) => resolve(b), "image/jpeg", quality));

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).split(",")[1] ?? "");
    r.onerror = () => reject(new Error("Lecture impossible"));
    r.readAsDataURL(blob);
  });
}

/** Réduit la photo choisie (900 px max, JPEG, < 1,5 Mo) et la prépare pour l'envoi. */
export async function preparePhoto(file: File): Promise<PreparedPhoto> {
  if (!file.type.startsWith("image/")) throw new Error("Choisis une image (photo).");
  let loaded;
  try {
    loaded = await loadImage(file);
  } catch {
    throw new Error("Cette image n'a pas pu être lue. Essaie une autre photo (JPEG ou PNG).");
  }
  try {
    const { width, height } = fitWithin(loaded.width, loaded.height, PHOTO_MAX_SIDE);
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Ton navigateur ne peut pas traiter la photo.");
    ctx.fillStyle = "#ffffff"; // fond blanc pour les PNG transparents
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(loaded.img, 0, 0, width, height);

    let quality = 0.86;
    let blob = await toBlob(canvas, quality);
    while (blob && blob.size > PHOTO_MAX_BYTES && quality > 0.4) {
      quality -= 0.1;
      blob = await toBlob(canvas, quality);
    }
    if (!blob || blob.size > PHOTO_MAX_BYTES)
      throw new Error("La photo est trop lourde même réduite. Essaie une autre photo.");
    return {
      base64: await blobToBase64(blob),
      bytes: blob.size,
      previewUrl: URL.createObjectURL(blob),
      width,
      height,
    };
  } finally {
    loaded.close();
  }
}
