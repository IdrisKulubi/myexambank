import { useCallback, useEffect, useState } from "react";
import { Platform } from "react-native";
import { Directory, File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";
import { getDownloadUrl } from "./api";
import type { Paper } from "./types";

/*
 * Papers on the phone.
 *
 * Two different things, both started from the "Download" button:
 *
 * 1. An offline copy, kept in the app's private document directory as
 *    "<paper id>.pdf". It survives app restarts and cache clean-ups, so the
 *    paper opens with no internet. It's removed on sign-out / app delete.
 * 2. Exporting that file out of the app:
 *    - iOS: the share sheet ("Save to Files", AirDrop, WhatsApp…).
 *    - Android: the system folder picker (Storage Access Framework); we write
 *      the PDF into the folder the student picks. No storage permission needed.
 */

export type SaveResult = "saved" | "shared" | "cancelled";

/** "BBS 1101 - May 2024.pdf", safe for every file system. */
export function pdfFileName(p: Paper) {
  const base = [p.courseCode, p.sitting].filter(Boolean).join(" - ") || p.fileName.replace(/\.pdf$/i, "");
  const kind = p.kind === "cat" ? " CAT" : "";
  return `${base}${kind}`.replace(/[\\/:*?"<>|]+/g, "-").trim() + ".pdf";
}

function offlineDir() {
  const dir = new Directory(Paths.document, "papers");
  if (!dir.exists) dir.create({ intermediates: true, idempotent: true });
  return dir;
}

/** The offline copy of a paper, or null when it hasn't been downloaded. */
export function getOfflineCopy(p: Pick<Paper, "id">): File | null {
  try {
    const file = new File(offlineDir(), `${p.id}.pdf`);
    return file.exists ? file : null;
  } catch {
    return null;
  }
}

/** Deletes every offline paper (sign-out). */
export function clearOfflinePapers() {
  try {
    const dir = new Directory(Paths.document, "papers");
    if (dir.exists) dir.delete();
  } catch {
    // nothing to clear
  }
}

/** Downloads the PDF into the offline library (no-op if it's already there). */
export async function ensureOfflineCopy(p: Paper): Promise<File> {
  const existing = getOfflineCopy(p);
  if (existing) return existing;
  const { url } = await getDownloadUrl(p.id);
  const target = new File(offlineDir(), `${p.id}.pdf`);
  // Download to a temp name first so a dropped connection never leaves a
  // half-written file that would later be mistaken for a complete paper.
  const temp = new File(offlineDir(), `${p.id}.part`);
  if (temp.exists) temp.delete();
  const done = await File.downloadFileAsync(url, temp, { idempotent: true });
  // move/copy are async in this expo-file-system version: await them, or the
  // file isn't there yet when we hand it to the share sheet.
  await done.move(target);
  return target;
}

/** Re-checks whether a paper is saved; `refresh` after saving. */
export function useOfflineCopy(p: Pick<Paper, "id"> | undefined) {
  const [copy, setCopy] = useState<File | null>(null);
  const refresh = useCallback(() => setCopy(p ? getOfflineCopy(p) : null), [p?.id]);
  useEffect(refresh, [refresh]);
  return { copy, refresh };
}

/** Shows a saved PDF. Offline PDFs can't go through the in-app browser, so we use the system viewer. */
export async function openOfflineCopy(file: File, p: Paper) {
  if (!(await Sharing.isAvailableAsync())) throw new Error("Opening files isn't available on this device.");
  // Share a readable name ("BBS 1101 - May 2024.pdf"), not the uuid we store it under.
  const dir = new Directory(Paths.cache, "share");
  if (!dir.exists) dir.create({ intermediates: true, idempotent: true });
  const named = new File(dir, pdfFileName(p));
  if (named.exists) named.delete();
  await file.copy(named);
  await Sharing.shareAsync(named.uri, {
    mimeType: "application/pdf",
    UTI: "com.adobe.pdf",
    dialogTitle: pdfFileName(p),
  });
}

export async function savePaperToDevice(p: Paper): Promise<SaveResult> {
  if (Platform.OS === "android") {
    // Ask for the folder first, so cancelling costs no download.
    let folder: Directory;
    try {
      folder = await Directory.pickDirectoryAsync();
    } catch {
      return "cancelled"; // picker dismissed
    }
    const local = await ensureOfflineCopy(p);
    const out = folder.createFile(pdfFileName(p), "application/pdf");
    await out.write(await local.bytes());
    return "saved";
  }

  const local = await ensureOfflineCopy(p);
  await openOfflineCopy(local, p);
  return "shared";
}
