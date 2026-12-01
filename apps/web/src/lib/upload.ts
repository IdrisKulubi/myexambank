"use client";

import { createUpload, presignUpload, putToStorage, type UploadDetails } from "@/lib/api-client";

/*
 * Browser side of student uploads (same flow as the phone app): PUT each file straight
 * to storage via a presigned URL, then register it. Student uploads wait for review;
 * page photos are joined into one PDF by the server.
 */

export const MAX_PAGES = 30;
export const MAX_FILE_BYTES = 30 * 1024 * 1024;
const MAX_EDGE = 2400; // px; plenty for reading, a fraction of a phone photo's size

export const DOC_TYPES: Record<string, string> = {
  "application/pdf": "PDF",
  "application/msword": "Word",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "Word",
};

export function docTypeOf(file: File): string | null {
  if (file.type in DOC_TYPES) return file.type;
  const ext = file.name.toLowerCase().split(".").pop();
  return ext === "pdf"
    ? "application/pdf"
    : ext === "doc"
      ? "application/msword"
      : ext === "docx"
        ? "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
        : null;
}

export function isImage(file: File) {
  return file.type.startsWith("image/") || /\.(jpe?g|png|webp|heic|heif)$/i.test(file.name);
}

export type Page = { id: string; blob: Blob; previewUrl: string };

/**
 * Decodes any photo the browser can read, scales it down to MAX_EDGE and re-encodes it
 * as JPEG, so the server only ever gets small JPEGs it can put into the PDF.
 */
export async function preparePage(file: File): Promise<Page> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new Error(`“${file.name}” can't be read here. Use JPG or PNG photos.`);
  }
  const scale = Math.min(1, MAX_EDGE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#fff"; // transparent PNGs become white pages, not black
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const blob = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Couldn't prepare that photo."))), "image/jpeg", 0.8),
  );
  return { id: crypto.randomUUID(), blob, previewUrl: URL.createObjectURL(blob) };
}

async function sendOne(blob: Blob, contentType: string, fileName: string, onProgress: (f: number) => void) {
  const { url, key } = await presignUpload({ fileName, contentType });
  await putToStorage(url, blob, contentType, onProgress);
  onProgress(1);
  return key;
}

export type UploadSource = { file: File; contentType: string } | { pages: Page[] };

/** Progress runs 0..0.95 while sending; the rest is the server registering / joining pages. */
export async function submitUpload(source: UploadSource, details: UploadDetails, onProgress: (f: number) => void) {
  if ("file" in source) {
    const key = await sendOne(source.file, source.contentType, source.file.name, (f) => onProgress(f * 0.95));
    return createUpload({ ...details, key, fileName: source.file.name });
  }
  const done = new Array<number>(source.pages.length).fill(0);
  const keys: string[] = [];
  for (let i = 0; i < source.pages.length; i++) {
    keys.push(
      await sendOne(source.pages[i].blob, "image/jpeg", `page-${i + 1}.jpg`, (f) => {
        done[i] = f;
        onProgress((done.reduce((a, b) => a + b, 0) / done.length) * 0.95);
      }),
    );
  }
  return createUpload({ ...details, pages: keys });
}

export const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];
