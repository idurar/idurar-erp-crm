const multer = require('multer');
const fileFilter = require('./utils/LocalfileFilter');

import type { Request, Response, NextFunction } from 'express';

const IMG402_ENDPOINT = 'https://img402.dev/api/free';
const MAX_SIZE_BYTES = 1 * 1024 * 1024; // 1MB

const img402Upload = ({ fileType = 'image', fieldName = 'settingValue' } = {}) => {
  const upload = multer({
    storage: multer.memoryStorage(),
    fileFilter: fileFilter(fileType),
    limits: { fileSize: MAX_SIZE_BYTES },
  }).single('file');

  return (req: Request, res: Response, next: NextFunction) => {
    upload(req, res, async (err: unknown) => {
      if (err) {
        return next(err as unknown as Error);
      }
      const file = (req as { file?: { buffer: Buffer; mimetype: string; originalname: string } }).file;
      if (!file) {
        return res.status(400).json({
          success: false,
          result: null,
          message: 'No file provided',
        });
      }
      try {
        const formData = new FormData();
        const blob = new Blob([file.buffer as any], { type: file.mimetype });
        formData.append('file', blob, file.originalname);

        const response = await fetch(IMG402_ENDPOINT, {
          method: 'POST',
          body: formData,
        });

        const data: unknown = await response.json();
        const dataMsg = data as { message?: string; error?: string; url?: string };
        if (!response.ok || !dataMsg || !dataMsg.url) {
          return res.status(response.status || 500).json({
            success: false,
            result: null,
            message: (dataMsg && (dataMsg.message || dataMsg.error)) || 'img402 upload failed',
          });
        }

        req.body = req.body || {};
        req.body[fieldName] = dataMsg.url;
        return next();
      } catch (error: unknown) {
        return next(error as unknown as Error);
      }
    });
  };
};

module.exports = img402Upload;

export {};
