const acceptedTypes = new Set(["image/jpeg", "image/png", "image/webp"]);
const maximumBytes = 15 * 1024 * 1024;
const passthroughBytes = 1024 * 1024;
const maximumEdge = 2000;

export function validateImage(file: File) {
  if (!acceptedTypes.has(file.type)) {
    throw new Error("Choose a JPEG, PNG, or WebP image.");
  }

  if (file.size > maximumBytes) {
    throw new Error("Choose an image smaller than 15 MB.");
  }
}

export async function compressImage(file: File): Promise<File> {
  validateImage(file);

  if (file.size < passthroughBytes) {
    return file;
  }

  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, maximumEdge / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext("2d");

    if (!context) throw new Error("Canvas is unavailable.");
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();

    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (value) => (value ? resolve(value) : reject(new Error("No image data."))),
        "image/webp",
        0.82,
      );
    });

    return new File([blob], file.name.replace(/\.[^.]+$/, ".webp"), {
      type: "image/webp",
      lastModified: file.lastModified,
    });
  } catch {
    throw new Error("This screenshot could not be prepared. Try another image.");
  }
}
