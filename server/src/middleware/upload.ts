import multer from 'multer';
import type { RequestHandler } from 'express';
import { env } from '../config/env.js';
import { AppError } from '../utils/errors.js';

/** Memory storage: the file is validated and stored in PostgreSQL, never written to disk. */
const uploader = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: env.MAX_PDF_MB * 1024 * 1024, files: 1, fields: 10 },
  fileFilter: (_req, file, cb) => {
    const okName = file.originalname.toLowerCase().endsWith('.pdf');
    const okMime = file.mimetype === 'application/pdf' || file.mimetype === 'application/x-pdf';
    if (!okName || !okMime) return cb(new AppError('FILE_INVALID', 'Please upload a PDF file.'));
    cb(null, true);
  },
});

/** Single optional PDF in the given form field, with friendly error messages. */
export const uploadPdf = (field: string): RequestHandler => {
  const handler = uploader.single(field);
  return (req, res, next) => {
    handler(req, res, (err: unknown) => {
      if (!err) return next();
      if (err instanceof AppError) return next(err);
      if (err instanceof multer.MulterError) {
        if (err.code === 'LIMIT_FILE_SIZE') return next(new AppError('FILE_INVALID', `This file is too large. The limit is ${env.MAX_PDF_MB} MB.`));
        return next(new AppError('FILE_INVALID', 'Upload failed. Please upload a single PDF file.'));
      }
      next(err);
    });
  };
};
