import { NextRequest, NextResponse } from 'next/server';
import { promises as fs } from 'fs';
import path from 'path';
import { randomUUID } from 'crypto';

const MAX_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB

const ALLOWED_EXTENSION_MIMES: Record<string, string[]> = {
  '.png': ['image/png'],
  '.jpg': ['image/jpeg'],
  '.jpeg': ['image/jpeg'],
  '.webp': ['image/webp'],
  '.gif': ['image/gif'],
  '.pdf': ['application/pdf'],
  '.txt': ['text/plain', 'application/octet-stream', ''],
  '.log': ['text/plain', 'application/octet-stream', ''],
  '.csv': ['text/csv', 'text/plain', 'application/vnd.ms-excel', ''],
  '.json': ['application/json', 'text/plain'],
};

export async function POST(req: NextRequest) {
  try {
    const formData = await req.formData();
    const file = formData.get('file') as File | null;

    if (!file) {
      return NextResponse.json(
        { error: 'No file provided in upload request.' },
        { status: 400 }
      );
    }

    if (file.size <= 0) {
      return NextResponse.json(
        { error: 'Uploaded file is empty.' },
        { status: 400 }
      );
    }

    if (file.size > MAX_UPLOAD_BYTES) {
      return NextResponse.json(
        { error: 'Attachment exceeds the 5 MB file size limit.' },
        { status: 413 }
      );
    }

    const originalBase = path.basename(file.name || 'attachment');
    const ext = path.extname(originalBase).toLowerCase();
    const allowedMimes = ALLOWED_EXTENSION_MIMES[ext];
    const mime = (file.type || '').toLowerCase();

    if (!allowedMimes || (mime && !allowedMimes.includes(mime))) {
      return NextResponse.json(
        {
          error:
            'Unsupported file type. Allowed formats: PNG, JPG, WEBP, GIF, PDF, TXT, LOG, CSV, JSON.',
        },
        { status: 400 }
      );
    }

    const stem = path
      .basename(originalBase, ext)
      .replace(/[^a-zA-Z0-9._-]/g, '_')
      .slice(0, 48);
    const filename = `${Date.now()}-${randomUUID().slice(0, 8)}-${stem || 'file'}${ext}`;
    const publicUploadsDir = path.join(process.cwd(), 'public', 'uploads');

    await fs.mkdir(publicUploadsDir, { recursive: true });
    const bytes = await file.arrayBuffer();
    const buffer = Buffer.from(bytes);
    const filePath = path.join(publicUploadsDir, filename);
    await fs.writeFile(filePath, buffer);

    return NextResponse.json({
      url: `/uploads/${filename}`,
      name: originalBase,
      size: file.size,
      mimeType: mime || allowedMimes[0] || 'application/octet-stream',
    });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'File upload failed';
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
