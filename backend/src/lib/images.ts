import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { env } from '../config/env';
import { relativeUploadPath } from '../middleware/upload';
import { prisma } from './prisma';

type UploadedFile = Express.Multer.File;

/** Listing images can live on the API disk or at a hosted HTTPS URL. */
export function isHostedImage(imagePath: string): boolean {
  try {
    const url = new URL(imagePath);
    return url.protocol === 'https:' && url.hostname === 'res.cloudinary.com';
  } catch {
    return false;
  }
}

/** Only real images belong in a listing gallery — reject a stray PDF. */
export function assertImages(files: UploadedFile[]): void {
  for (const f of files) {
    if (!f.mimetype.startsWith('image/')) {
      // The upload was already written to disk by multer; clean it up.
      fs.rm(f.path, { force: true }, () => undefined);
      throw new Error(`"${f.originalname}" is not an image`);
    }
  }
}

/** Rows to create for a batch of uploaded files, numbered after `startFrom`. */
export function imageRows(files: UploadedFile[], startFrom = 0) {
  return files.map((f, i) => ({
    originalName: f.originalname,
    storedName: path.basename(f.path),
    path: relativeUploadPath(f.path),
    mimeType: f.mimetype,
    sizeBytes: f.size,
    sortOrder: startFrom + i,
  }));
}

async function backupListingPhotos(files: UploadedFile[]) {
  // MongoDB has a 16 MiB document limit. Larger custom uploads still use the listing disk.
  const rows = [];
  for (const file of files) {
    if (file.size > 15 * 1024 * 1024) continue;
    const content = await fs.promises.readFile(file.path);
    const thumbnail = await sharp(content).rotate().resize(160, 160, { fit: 'cover' }).webp()
      .toBuffer().catch(() => null);
    rows.push({
      path: relativeUploadPath(file.path),
      mimeType: file.mimetype,
      content: new Uint8Array(content),
      thumbnail: thumbnail ? new Uint8Array(thumbnail) : null,
    });
  }
  return rows.map((data) => prisma.listingPhotoFile.create({ data, select: { path: true } }));
}

/** Delete the file backing an image row from disk (best-effort). */
export function unlinkImage(relPath: string): void {
  if (isHostedImage(relPath)) return;
  const abs = path.join(env.upload.dir, relPath);
  fs.rm(abs, { force: true }, () => undefined);
}

/** Shape an image row for API responses. */
export function publicImage(img: { id: string; path: string; originalName: string; sortOrder: number }) {
  return { id: img.id, url: isHostedImage(img.path) ? img.path : `/uploads/${img.path}`, name: img.originalName, sortOrder: img.sortOrder };
}

export const propertyImages = {
  async add(propertyId: string, files: UploadedFile[]) {
    assertImages(files);
    const count = await prisma.propertyImage.count({ where: { propertyId } });
    const inserted = await prisma.$transaction([
      ...imageRows(files, count).map((row) =>
        prisma.propertyImage.create({ data: { ...row, propertyId } }),
      ),
      ...await backupListingPhotos(files),
    ]);
    return inserted.slice(0, files.length);
  },
  async remove(propertyId: string, imageId: string) {
    const img = await prisma.propertyImage.findFirst({ where: { id: imageId, propertyId } });
    if (!img) return null;
    await prisma.$transaction([
      prisma.propertyImage.delete({ where: { id: imageId } }),
      prisma.listingPhotoFile.deleteMany({ where: { path: img.path } }),
    ]);
    unlinkImage(img.path);
    return img;
  },
};

export const roomImages = {
  async add(roomId: string, files: UploadedFile[]) {
    assertImages(files);
    const count = await prisma.roomImage.count({ where: { roomId } });
    const inserted = await prisma.$transaction([
      ...imageRows(files, count).map((row) => prisma.roomImage.create({ data: { ...row, roomId } })),
      ...await backupListingPhotos(files),
    ]);
    return inserted.slice(0, files.length);
  },
  async remove(roomId: string, imageId: string) {
    const img = await prisma.roomImage.findFirst({ where: { id: imageId, roomId } });
    if (!img) return null;
    await prisma.$transaction([
      prisma.roomImage.delete({ where: { id: imageId } }),
      prisma.listingPhotoFile.deleteMany({ where: { path: img.path } }),
    ]);
    unlinkImage(img.path);
    return img;
  },
};
