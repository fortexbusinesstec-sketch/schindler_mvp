import { NextResponse } from 'next/server';
import db from '@/lib/db';
import { requireTechnicianOrAdminForOrder, requireWebSessionRequest } from '@/lib/auth/guards';
import { uploadFile, deleteFile, generateFileKey, getFileKeyFromUrl } from '@/lib/r2';

const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024

type BoundedBody =
  | { kind: 'body'; bytes: Uint8Array }
  | { kind: 'empty' }
  | { kind: 'too_large' }

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const workOrderId = searchParams.get('work_order_id');
    
    if (!workOrderId) {
      return NextResponse.json({ error: 'work_order_id is required' }, { status: 400 });
    }

    const access = await requireTechnicianOrAdminForOrder(request, workOrderId);
    if (!access.ok) return access.response;

    const result = await db.execute({
      sql: `
        SELECT id, work_order_id, file_url, file_type, category, description, uploaded_at
        FROM work_order_attachments 
        WHERE work_order_id = ?
        ORDER BY uploaded_at DESC
      `,
      args: [workOrderId]
    });

    const attachments = result.rows.map(row => ({
      id: row.id as string,
      work_order_id: row.work_order_id as string,
      file_url: row.file_url as string,
      file_type: row.file_type as string,
      category: row.category as string,
      description: row.description as string | null,
      uploaded_at: row.uploaded_at as string,
    }));

    return NextResponse.json({ attachments });
  } catch (error) {
    console.error('Error fetching attachments:', error);
    return NextResponse.json({ error: 'Failed to fetch attachments' }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const session = await requireWebSessionRequest(request);
  if (!session.ok) return session.response;
  const contentLength = Number(request.headers.get('content-length'));
  if (Number.isFinite(contentLength) && contentLength > MAX_ATTACHMENT_BYTES) {
    return NextResponse.json({ error: 'Attachment is too large' }, { status: 413 });
  }

  const boundedBody = await readBoundedBody(request);
  if (boundedBody.kind === 'too_large') {
    return NextResponse.json({ error: 'Attachment is too large' }, { status: 413 });
  }
  if (boundedBody.kind === 'empty') {
    return NextResponse.json({ error: 'Invalid multipart payload' }, { status: 400 });
  }

  try {
    let formData: FormData;
    try {
      formData = await boundedMultipartRequest(request, boundedBody.bytes).formData();
    } catch {
      return NextResponse.json({ error: 'Invalid multipart payload' }, { status: 400 });
    }
    const work_order_id = formData.get('work_order_id') as string;
    const category = formData.get('category') as string;
    const description = formData.get('description') as string | null;
    const file = formData.get('file') as File | null;

    if (!work_order_id || !file) {
      return NextResponse.json({ error: 'work_order_id and file are required' }, { status: 400 });
    }
    if (file.size > MAX_ATTACHMENT_BYTES) {
      return NextResponse.json({ error: 'Attachment is too large' }, { status: 413 });
    }

    const access = await requireTechnicianOrAdminForOrder(request, work_order_id, session.user);
    if (!access.ok) return access.response;

    const bytes = await file.arrayBuffer();
    const buffer = Buffer.from(bytes);
    
    const fileKey = generateFileKey(work_order_id, file.name);
    const contentType = file.type || 'image/jpeg';
    
    const fileUrl = await uploadFile(buffer, fileKey, contentType);

    const id = `ATT-${Date.now()}-${Math.random().toString(36).substr(2, 4).toUpperCase()}`;

    await db.execute({
      sql: `
        INSERT INTO work_order_attachments (id, work_order_id, file_url, file_type, category, description)
        VALUES (?, ?, ?, ?, ?, ?)
      `,
      args: [id, work_order_id, fileUrl, 'IMAGE', category || 'GENERAL', description || null]
    });

    return NextResponse.json({ 
      success: true, 
      id,
      file_url: fileUrl 
    });
  } catch (error) {
    console.error('Error creating attachment:', error);
    return NextResponse.json({ error: 'Failed to create attachment' }, { status: 500 });
  }
}

async function readBoundedBody(request: Request): Promise<BoundedBody> {
  if (!request.body) return { kind: 'empty' }

  const reader = request.body.getReader()
  const chunks: Uint8Array[] = []
  let total = 0
  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      total += value.byteLength
      if (total > MAX_ATTACHMENT_BYTES) {
        await reader.cancel('Attachment exceeds upload limit')
        return { kind: 'too_large' }
      }
      chunks.push(value)
    }
  } finally {
    reader.releaseLock()
  }

  if (total === 0) return { kind: 'empty' }
  const bytes = new Uint8Array(total)
  let offset = 0
  for (const chunk of chunks) {
    bytes.set(chunk, offset)
    offset += chunk.byteLength
  }
  return { kind: 'body', bytes }
}

function boundedMultipartRequest(request: Request, bytes: Uint8Array): Request {
  const headers = new Headers(request.headers)
  headers.delete('content-length')
  const payload = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer
  return new Request(request.url, {
    method: request.method,
    headers,
    body: payload,
  })
}

export async function DELETE(request: Request) {
  const session = await requireWebSessionRequest(request);
  if (!session.ok) return session.response;
  try {
    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');

    if (!id) {
      return NextResponse.json({ error: 'id is required' }, { status: 400 });
    }

    const result = await db.execute({
      sql: 'SELECT file_url, work_order_id FROM work_order_attachments WHERE id = ?',
      args: [id]
    });

    if (result.rows.length === 0 || typeof result.rows[0].work_order_id !== 'string') {
      return NextResponse.json({ error: 'Attachment not found' }, { status: 404 });
    }

    const access = await requireTechnicianOrAdminForOrder(request, result.rows[0].work_order_id, session.user);
    if (!access.ok) return access.response;

    if (result.rows.length > 0) {
      const fileUrl = result.rows[0].file_url as string;
      const fileKey = getFileKeyFromUrl(fileUrl);
      
      if (fileKey) {
        try {
          await deleteFile(fileKey);
        } catch (deleteError) {
          console.error('Error deleting file from R2:', deleteError);
        }
      }
    }

    await db.execute({
      sql: 'DELETE FROM work_order_attachments WHERE id = ?',
      args: [id]
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Error deleting attachment:', error);
    return NextResponse.json({ error: 'Failed to delete attachment' }, { status: 500 });
  }
}
