import { DeleteObjectCommand, HeadObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3'
import { getSignedUrl } from '@aws-sdk/s3-request-presigner'

const r2Client = new S3Client({
  region: 'auto',
  endpoint: process.env.R2_S3_API,
  credentials: {
    accessKeyId: process.env.R2_ACCESS_KEY_ID || '',
    secretAccessKey: process.env.R2_SECRET_ACCESS_KEY || '',
  },
});

const BUCKET_NAME = process.env.R2_BUCKET_NAME || '';
const PUBLIC_URL = process.env.R2_PUBLIC_URL || '';

export async function uploadFile(
  file: Buffer,
  key: string,
  contentType: string = 'image/jpeg'
): Promise<string> {
  const command = new PutObjectCommand({
    Bucket: BUCKET_NAME,
    Key: key,
    Body: file,
    ContentType: contentType,
  });

  await r2Client.send(command);
  
  return `${PUBLIC_URL}/${key}`;
}

export async function deleteFile(key: string): Promise<void> {
  const command = new DeleteObjectCommand({
    Bucket: BUCKET_NAME,
    Key: key,
  });

  await r2Client.send(command);
}

export type R2UploadStorage = {
  bucket: string
  presignPut(input: {
    key: string
    contentType: string
    contentLength: number
    checksum: string | null
    expiresInSeconds: number
  }): Promise<string>
  headObject(input: { key: string; bucket: string }): Promise<{
    key: string
    bucket: string
    contentType: string | null
    contentLength: number | null
    checksum: string | null
  }>
  publicUrl(key: string): string
}

export const r2UploadStorage: R2UploadStorage = {
  bucket: BUCKET_NAME,
  async presignPut({ key, contentType, contentLength, checksum, expiresInSeconds }) {
    const command = new PutObjectCommand({
      Bucket: requiredBucket(),
      Key: key,
      ContentType: contentType,
      ContentLength: contentLength,
      ...(checksum ? { ChecksumSHA256: checksum } : {}),
    })
    return getSignedUrl(r2Client, command, { expiresIn: expiresInSeconds })
  },
  async headObject({ key, bucket }) {
    if (bucket !== requiredBucket()) throw new Error('Unexpected R2 bucket')
    const object = await r2Client.send(new HeadObjectCommand({ Bucket: bucket, Key: key, ChecksumMode: 'ENABLED' }))
    return {
      key,
      bucket,
      contentType: object.ContentType ?? null,
      contentLength: object.ContentLength ?? null,
      checksum: object.ChecksumSHA256 ?? null,
    }
  },
  publicUrl(key) {
    if (!PUBLIC_URL) throw new Error('R2_PUBLIC_URL environment variable is not defined')
    return new URL(key, `${PUBLIC_URL.replace(/\/$/, '')}/`).toString()
  },
}

export function generateFileKey(workOrderId: string, filename: string): string {
  const timestamp = Date.now();
  const random = Math.random().toString(36).substring(2, 6);
  const ext = filename.split('.').pop() || 'jpg';
  return `ot/${workOrderId}/${timestamp}_${random}.${ext}`;
}

export function getFileKeyFromUrl(url: string): string | null {
  try {
    const urlObj = new URL(url);
    const pathname = urlObj.pathname;
    return pathname.startsWith('/') ? pathname.slice(1) : pathname;
  } catch {
    return null;
  }
}

function requiredBucket(): string {
  if (!BUCKET_NAME) throw new Error('R2_BUCKET_NAME environment variable is not defined')
  return BUCKET_NAME
}
