import path from 'node:path';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import morgan from 'morgan';
import { env } from './config/env';
import { errorHandler, notFoundHandler } from './middleware/error';
import { globalLimiter } from './middleware/rateLimit';
import { apiRouter } from './routes';
import { aiClient } from './lib/aiClient';
import { prisma } from './lib/prisma';
import { asyncHandler } from './lib/http';

export function createApp() {
  const app = express();

  app.set('trust proxy', 1);
  app.use(helmet());
  app.use(
    cors({
      origin: env.corsOrigin,
      credentials: true,
    }),
  );
  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: true }));
  app.use(morgan(env.isProd ? 'combined' : 'dev'));
  app.use(globalLimiter);

  app.get('/health', (_req, res) => {
    void aiClient.warmup();
    res.json({ status: 'ok', service: 'srms-backend', time: new Date().toISOString(), ai: { status: aiClient.warmupStatus } });
  });

  // Listing images are public; documents and work photos use /api/v1/files.
  for (const kind of ['property-images', 'room-images']) {
    app.use(`/uploads/${kind}`, express.static(path.join(env.upload.dir, kind), {
      index: false,
      dotfiles: 'deny',
      setHeaders: (res) => {
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
      },
    }));
    app.get(`/uploads/${kind}/:filename`, asyncHandler(async (req, res, next) => {
      const { filename } = req.params;
      if (!/^\d+-[a-f\d]+\.(?:jpg|png|webp|heic)$/.test(filename)) return next();
      const photoPath = `${kind}/${filename}`;
      const where = { path: photoPath };
      const linked = kind === 'room-images'
        ? await prisma.roomImage.findFirst({ where, select: { id: true } })
        : await prisma.propertyImage.findFirst({ where, select: { id: true } });
      if (!linked) return next();
      if (req.query.thumbnail === '1') {
        const preview = await prisma.listingPhotoFile.findUnique({ where, select: { thumbnail: true } });
        if (preview?.thumbnail) {
          res.set('Cross-Origin-Resource-Policy', 'cross-origin').set('Cache-Control', 'public, max-age=3600');
          return res.type('image/webp').send(Buffer.from(preview.thumbnail));
        }
      }
      const file = await prisma.listingPhotoFile.findUnique({ where, select: { mimeType: true, content: true } });
      if (!file) return next();
      res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
      res.setHeader('Cache-Control', 'public, max-age=3600');
      res.type(file.mimeType).send(Buffer.from(file.content));
    }));
  }

  app.use('/api/v1', apiRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

export const uploadsRoot = path.resolve(env.upload.dir);
