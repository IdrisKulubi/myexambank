import { Alert, Linking } from "react-native";
import * as DocumentPicker from "expo-document-picker";
import * as ImagePicker from "expo-image-picker";
import { createUploadTask, FileSystemUploadType } from "expo-file-system/legacy";
import { useQuery } from "@tanstack/react-query";
import { createUpload, listMyUploads, presignUpload, type UploadDetails } from "./api";

/*
 * Student uploads: pick a PDF / Word file or photograph the pages, PUT each file
 * straight to storage through a presigned URL, then register the upload. Student
 * uploads wait for admin review; photos are joined into one PDF on the server.
 */

export const MAX_PAGES = 30;
const MB = 1024 * 1024;
export const MAX_FILE_BYTES = 30 * MB;

export const MY_UPLOADS_KEY = ["uploads", "mine"] as const;

export function useMyUploads() {
  return useQuery({ queryKey: MY_UPLOADS_KEY, queryFn: listMyUploads });
}

export type PickedFile = { uri: string; name: string; mimeType: string; size: number | null };
export type PickedPage = { uri: string; mimeType: "image/jpeg" | "image/png"; width: number; height: number };

const DOC_TYPES = [
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
];

/** Files app / Drive / Downloads: one PDF or Word file. Null when cancelled. */
export async function pickDocument(): Promise<PickedFile | null> {
  const res = await DocumentPicker.getDocumentAsync({ type: DOC_TYPES, copyToCacheDirectory: true });
  if (res.canceled || !res.assets?.[0]) return null;
  const a = res.assets[0];
  const mimeType = a.mimeType && DOC_TYPES.includes(a.mimeType) ? a.mimeType : guessDocType(a.name);
  if (!mimeType) {
    Alert.alert("Choose a PDF or Word file", "Other file types can't be uploaded.");
    return null;
  }
  if (a.size && a.size > MAX_FILE_BYTES) {
    Alert.alert("That file is too large", "Files can be up to 30 MB.");
    return null;
  }
  return { uri: a.uri, name: a.name, mimeType, size: a.size ?? null };
}

function guessDocType(name: string): string | null {
  const ext = name.toLowerCase().split(".").pop();
  return ext === "pdf" ? DOC_TYPES[0] : ext === "doc" ? DOC_TYPES[1] : ext === "docx" ? DOC_TYPES[2] : null;
}

function toPages(assets: ImagePicker.ImagePickerAsset[]): PickedPage[] {
  return assets.map((a) => ({
    uri: a.uri,
    // "Compatible" representation hands back JPEG; screenshots may stay PNG.
    mimeType: a.mimeType === "image/png" ? "image/png" : "image/jpeg",
    width: a.width,
    height: a.height,
  }));
}

const PHOTO_OPTIONS: ImagePicker.ImagePickerOptions = {
  mediaTypes: ["images"],
  quality: 0.6, // readable text, a fraction of the size
  exif: false,
  preferredAssetRepresentationMode: ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
};

function explainDenied(what: "camera" | "photos") {
  Alert.alert(
    what === "camera" ? "Allow camera access" : "Allow photo access",
    `MyExamHub needs access to your ${what === "camera" ? "camera to photograph" : "photos to choose"} the paper's pages. You can turn this on in Settings.`,
    [
      { text: "Not now", style: "cancel" },
      { text: "Open Settings", onPress: () => void Linking.openSettings() },
    ],
  );
}

/** Photograph one page with the camera. */
export async function takePagePhoto(): Promise<PickedPage[]> {
  const perm = await ImagePicker.requestCameraPermissionsAsync();
  if (!perm.granted) {
    explainDenied("camera");
    return [];
  }
  const res = await ImagePicker.launchCameraAsync(PHOTO_OPTIONS);
  return res.canceled ? [] : toPages(res.assets);
}

/** Choose page photos from the library, in the order tapped. */
export async function choosePagePhotos(remaining: number): Promise<PickedPage[]> {
  const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!perm.granted && perm.accessPrivileges !== "limited") {
    explainDenied("photos");
    return [];
  }
  const res = await ImagePicker.launchImageLibraryAsync({
    ...PHOTO_OPTIONS,
    allowsMultipleSelection: true,
    orderedSelection: true,
    selectionLimit: Math.max(1, remaining),
  });
  return res.canceled ? [] : toPages(res.assets).slice(0, remaining);
}

/** PUTs one local file to a presigned URL; reports 0..1 progress. */
async function putFile(uri: string, mimeType: string, fileName: string, onProgress: (f: number) => void) {
  const { url, key } = await presignUpload({ fileName, contentType: mimeType });
  const task = createUploadTask(
    url,
    uri,
    { httpMethod: "PUT", uploadType: FileSystemUploadType.BINARY_CONTENT, headers: { "Content-Type": mimeType } },
    (p) => {
      if (p.totalBytesExpectedToSend > 0) onProgress(p.totalBytesSent / p.totalBytesExpectedToSend);
    },
  );
  const res = await task.uploadAsync();
  if (!res || res.status < 200 || res.status >= 300) {
    throw new Error("The upload didn't go through. Check your connection and try again.");
  }
  onProgress(1);
  return key;
}

export type UploadSource = { file: PickedFile } | { pages: PickedPage[] };

/**
 * Uploads the file (or every page photo) and registers it. Progress runs 0..0.95 while
 * sending, then waits on the server (which joins photos into a PDF) for the rest.
 */
export async function submitUpload(source: UploadSource, details: UploadDetails, onProgress: (f: number) => void) {
  if ("file" in source) {
    const { file } = source;
    const key = await putFile(file.uri, file.mimeType, file.name, (f) => onProgress(f * 0.95));
    return createUpload({ ...details, key, fileName: file.name });
  }

  const { pages } = source;
  const done = new Array<number>(pages.length).fill(0);
  const report = () => onProgress((done.reduce((a, b) => a + b, 0) / pages.length) * 0.95);
  const keys: string[] = [];
  // One at a time keeps mobile data steady and the order obvious.
  for (let i = 0; i < pages.length; i++) {
    const p = pages[i]!;
    keys.push(
      await putFile(p.uri, p.mimeType, `page-${i + 1}.${p.mimeType === "image/png" ? "png" : "jpg"}`, (f) => {
        done[i] = f;
        report();
      }),
    );
  }
  return createUpload({ ...details, pages: keys });
}
