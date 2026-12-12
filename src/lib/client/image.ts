export interface PreparedImage {
  base64: string;
  mediaType: "image/jpeg";
  /** Object URL of the downscaled image, for showing in the UI. */
  previewUrl: string;
}

const MAX_SIDE = 1024;

function canvasToPrepared(canvas: HTMLCanvasElement): Promise<PreparedImage> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) return reject(new Error("Could not encode image"));
        const reader = new FileReader();
        reader.onerror = () => reject(new Error("Could not read image"));
        reader.onload = () => {
          const dataUrl = String(reader.result);
          resolve({
            base64: dataUrl.slice(dataUrl.indexOf(",") + 1),
            mediaType: "image/jpeg",
            previewUrl: URL.createObjectURL(blob),
          });
        };
        reader.readAsDataURL(blob);
      },
      "image/jpeg",
      0.82,
    );
  });
}

function draw(source: CanvasImageSource, width: number, height: number): HTMLCanvasElement {
  const scale = Math.min(1, MAX_SIDE / Math.max(width, height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas is not available");
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
  return canvas;
}

/** Downscales a picked file to at most 1024px on its long side and re-encodes as JPEG. */
export async function prepareFile(file: File): Promise<PreparedImage> {
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" }).catch(() => null);
  if (bitmap) {
    const canvas = draw(bitmap, bitmap.width, bitmap.height);
    bitmap.close();
    return canvasToPrepared(canvas);
  }
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    return await canvasToPrepared(draw(img, img.naturalWidth, img.naturalHeight));
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Grabs the current frame of a playing camera stream. */
export function prepareVideoFrame(video: HTMLVideoElement): Promise<PreparedImage> {
  return canvasToPrepared(draw(video, video.videoWidth, video.videoHeight));
}
