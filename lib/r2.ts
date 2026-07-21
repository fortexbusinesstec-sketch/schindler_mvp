import { DeleteObjectCommand, GetObjectCommand, HeadObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3'
import { getSignedUrl } from '@aws-sdk/s3-request-presigner'

let r2Client: S3Client | undefined

export async function uploadFile(
  file: Buffer,
  key: string,
  contentType: string = 'image/jpeg'
): Promise<string> {
  const command = new PutObjectCommand({
    Bucket: requiredBucket(),
    Key: key,
    Body: file,
    ContentType: contentType,
  });

  await client().send(command);
  
  return r2UploadStorage.publicUrl(key)
}

export async function deleteFile(key: string): Promise<void> {
  const command = new DeleteObjectCommand({
    Bucket: requiredBucket(),
    Key: key,
  });

  await client().send(command);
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
  deleteObject(input: { key: string; bucket: string }): Promise<void>
  publicUrl(key: string): string
}

export const r2UploadStorage: R2UploadStorage = {
  get bucket() { return requiredBucket() },
  async presignPut({ key, contentType, contentLength, checksum, expiresInSeconds }) {
    const command = new PutObjectCommand({
      Bucket: requiredBucket(),
      Key: key,
      ContentType: contentType,
      ContentLength: contentLength,
      ...(checksum ? { ChecksumSHA256: checksum } : {}),
    })
    return getSignedUrl(client(), command, {
      expiresIn: expiresInSeconds,
      signableHeaders: new Set(['content-type']),
      ...(checksum ? { unhoistableHeaders: new Set(['x-amz-checksum-sha256']) } : {}),
    })
  },
  async headObject({ key, bucket }) {
    if (bucket !== requiredBucket()) throw new Error('Unexpected R2 bucket')
    const object = await client().send(new HeadObjectCommand({ Bucket: bucket, Key: key, ChecksumMode: 'ENABLED' }))
    return {
      key,
      bucket,
      contentType: object.ContentType ?? null,
      contentLength: object.ContentLength ?? null,
      checksum: object.ChecksumSHA256 ?? null,
    }
  },
  async deleteObject({ key, bucket }) {
    if (bucket !== requiredBucket()) throw new Error('Unexpected R2 bucket')
    await client().send(new DeleteObjectCommand({ Bucket: bucket, Key: key }))
  },
  publicUrl(key) {
    return new URL(key, `${configuration().publicUrl.replace(/\/$/, '')}/`).toString()
  },
}

export async function getPresignedGetUrl(key: string, expiresInSeconds: number = 3600): Promise<string> {
  try {
    const command = new GetObjectCommand({
      Bucket: requiredBucket(),
      Key: key,
    })
    return await getSignedUrl(client(), command, { expiresIn: expiresInSeconds })
  } catch {
    return r2UploadStorage.publicUrl(key)
  }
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
  return configuration().bucket
}

function client(): S3Client {
  if (r2Client) return r2Client
  const config = configuration()
  r2Client = new S3Client({ region: 'auto', endpoint: config.endpoint, credentials: { accessKeyId: config.accessKeyId, secretAccessKey: config.secretAccessKey } })
  return r2Client
}

function configuration(): { endpoint: string; accessKeyId: string; secretAccessKey: string; bucket: string; publicUrl: string } {
  const endpoint = process.env.R2_S3_API
  const accessKeyId = process.env.R2_ACCESS_KEY_ID
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY
  const bucket = process.env.R2_BUCKET_NAME
  const publicUrl = process.env.R2_PUBLIC_URL
  if (!endpoint || !accessKeyId || !secretAccessKey || !bucket || !publicUrl) throw new Error('R2 configuration is incomplete')
  for (const value of [endpoint, publicUrl]) {
    const parsed = new URL(value)
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') throw new Error('R2 URL configuration must use http(s)')
  }
  return { endpoint, accessKeyId, secretAccessKey, bucket, publicUrl }
}
