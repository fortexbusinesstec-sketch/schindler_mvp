import { afterEach, describe, expect, it } from 'vitest'

const saved = { ...process.env }

afterEach(() => {
  process.env = { ...saved }
})

describe('R2 upload presigner', () => {
  it('signs content-type and keeps a declared checksum as a required signed header', async () => {
    Object.assign(process.env, {
      R2_S3_API: 'https://account.r2.cloudflarestorage.com', R2_ACCESS_KEY_ID: 'key', R2_SECRET_ACCESS_KEY: 'secret',
      R2_BUCKET_NAME: 'evidence', R2_PUBLIC_URL: 'https://cdn.example.test',
    })
    const { r2UploadStorage } = await import('@/lib/r2')

    const withChecksum = new URL(await r2UploadStorage.presignPut({
      key: 'ot/order/id.png', contentType: 'image/png', contentLength: 10, checksum: 'YWJj', expiresInSeconds: 600,
    }))
    const withoutChecksum = new URL(await r2UploadStorage.presignPut({
      key: 'ot/order/id.png', contentType: 'image/png', contentLength: 10, checksum: null, expiresInSeconds: 600,
    }))

    expect(withChecksum.searchParams.get('X-Amz-SignedHeaders')).toContain('content-type')
    expect(withChecksum.searchParams.get('X-Amz-SignedHeaders')).toContain('x-amz-checksum-sha256')
    expect(withoutChecksum.searchParams.get('X-Amz-SignedHeaders')).toContain('content-type')
    expect(withoutChecksum.searchParams.get('X-Amz-SignedHeaders')).not.toContain('x-amz-checksum-sha256')
  })
})
