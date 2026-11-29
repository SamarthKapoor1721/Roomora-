import { Router } from 'express';
import { z } from 'zod';
import { authenticate } from '../../middleware/authenticate';
import { AppError, badRequest } from '../../lib/errors';

export const locationsRoutes = Router();
const row = z.object({ name: z.string(), iso2: z.string().optional() });
const cache = new Map<string, { expires: number; rows: z.infer<typeof row>[] }>();
locationsRoutes.get(['/states', '/states/:code/cities'], authenticate, async (req, res, next) => {
  try {
    const code = req.params.code;
    if (code && !/^[A-Z]{2}$/.test(code)) throw badRequest('Invalid Indian state code');
    const path = code ? '/states/' + code + '/cities' : '/states';
    let entry = cache.get(path);
    if (!entry || entry.expires < Date.now()) {
      const key = process.env.CSC_API_KEY;
      if (!key) throw new Error('Missing directory configuration');
      const response = await fetch('https://api.countrystatecity.in/v1/countries/IN' + path, {
        headers: { 'X-CSCAPI-KEY': key }, signal: AbortSignal.timeout(8000),
      });
      if (!response.ok) throw new Error('Directory unavailable');
      const rows = row.array().parse(await response.json()).sort((a,b) => a.name.localeCompare(b.name));
      entry = { rows, expires: Date.now() + 86400000 };
      cache.set(path, entry);
    }
    res.json({ data: entry.rows });
  } catch (error) {
    next(error instanceof AppError ? error : new AppError(503, 'DIRECTORY_UNAVAILABLE', 'The location directory is unavailable. Please retry.'));
  }
});
