import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

export const DOWNLOAD_URL_TTL = 3600; // 1 hour
export const UPLOAD_URL_TTL = 900; // 15 minutes

let _client: S3Client | null = null;

function requireEnv(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`${name} is not defined`);
  return v;
}

function bucket(): string {
  return requireEnv("R2_BUCKET");
}

export function getR2Client(): S3Client {
  if (!_client) {
    _client = new S3Client({
      region: "auto",
      endpoint: requireEnv("R2_ENDPOINT"),
      credentials: {
        accessKeyId: requireEnv("R2_ACCESS_KEY_ID"),
        secretAccessKey: requireEnv("R2_SECRET_ACCESS_KEY"),
      },
    });
  }
  return _client;
}

/** Presigned GET URL (1h). Existing objects live at `papers/<uuid>.pdf`. */
export async function getDownloadUrl(
  key: string,
  opts: { fileName?: string } = {},
): Promise<string> {
  const cmd = new GetObjectCommand({
    Bucket: bucket(),
    Key: key,
    ...(opts.fileName
      ? {
          ResponseContentDisposition: `inline; filename*=UTF-8''${encodeURIComponent(opts.fileName)}`,
        }
      : {}),
  });
  return getSignedUrl(getR2Client(), cmd, { expiresIn: DOWNLOAD_URL_TTL });
}

/** Presigned PUT URL (15 min). The client must PUT with the same Content-Type. */
export async function getUploadUrl(
  key: string,
  contentType: string,
): Promise<string> {
  const cmd = new PutObjectCommand({
    Bucket: bucket(),
    Key: key,
    ContentType: contentType,
  });
  return getSignedUrl(getR2Client(), cmd, { expiresIn: UPLOAD_URL_TTL });
}

/** Reads a whole object into memory (used to join page photos into one PDF). */
export async function getObjectBytes(key: string): Promise<Uint8Array> {
  const res = await getR2Client().send(new GetObjectCommand({ Bucket: bucket(), Key: key }));
  if (!res.Body) throw new Error(`Empty object: ${key}`);
  return res.Body.transformToByteArray();
}

/** Streams an object's body, for proxying it without exposing a URL. */
export async function getObjectStream(
  key: string,
): Promise<{ body: ReadableStream; size: number | null }> {
  const res = await getR2Client().send(new GetObjectCommand({ Bucket: bucket(), Key: key }));
  if (!res.Body) throw new Error(`Empty object: ${key}`);
  return {
    body: res.Body.transformToWebStream(),
    size: res.ContentLength != null ? Number(res.ContentLength) : null,
  };
}

export async function putObject(key: string, body: Uint8Array, contentType: string): Promise<void> {
  await getR2Client().send(
    new PutObjectCommand({ Bucket: bucket(), Key: key, Body: body, ContentType: contentType }),
  );
}

/** Best effort: a leftover object only costs storage, so failures are swallowed. */
export async function deleteObject(key: string): Promise<void> {
  await getR2Client()
    .send(new DeleteObjectCommand({ Bucket: bucket(), Key: key }))
    .catch(() => undefined);
}

/** HeadObject; returns size/contentType or null when the object does not exist. */
export async function headObject(
  key: string,
): Promise<{ sizeBytes: number; contentType: string | null } | null> {
  try {
    const res = await getR2Client().send(
      new HeadObjectCommand({ Bucket: bucket(), Key: key }),
    );
    return {
      sizeBytes: Number(res.ContentLength ?? 0),
      contentType: res.ContentType ?? null,
    };
  } catch (err) {
    const e = err as { name?: string; $metadata?: { httpStatusCode?: number } };
    if (e?.name === "NotFound" || e?.$metadata?.httpStatusCode === 404) {
      return null;
    }
    throw err;
  }
}
