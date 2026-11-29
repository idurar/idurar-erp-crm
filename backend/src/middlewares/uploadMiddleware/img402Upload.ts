const multer = require('multer');
const fileFilter = require('./utils/LocalfileFilter');

const IMG402_ENDPOINT = 'https://img402.dev/api/free';
const MAX_SIZE_BYTES = 1 * 1024 * 1024; // 1MB

const img402Upload = ({ fileType = 'image', fieldName = 'settingValue' } = {}) => {
  const upload = multer({
    storage: multer.memoryStorage(),
    fileFilter: fileFilter(fileType),
    limits: { fileSize: MAX_SIZE_BYTES },
  }).single('file');

  return (req: any, res: any, next: any) => {
    upload(req, res, async (err: any) => {
      if (err) {
        return next(err);
      }
      if (!req.file) {
        return res.status(400).json({
          success: false,
          result: null,
          message: 'No file provided',
        });
      }
      try {
        const formData = new FormData();
        const blob = new Blob([req.file.buffer], { type: req.file.mimetype });
        formData.append('file', blob, req.file.originalname);

        const response = await fetch(IMG402_ENDPOINT, {
          method: 'POST',
          body: formData,
        });

        const data: any = await response.json();
        if (!response.ok || !data || !data.url) {
          return res.status(response.status || 500).json({
            success: false,
            result: null,
            message: (data && (data.message || data.error)) || 'img402 upload failed',
          });
        }

        req.body = req.body || {};
        req.body[fieldName] = data.url;
        return next();
      } catch (error: any) {
        return next(error);
      }
    });
  };
};

module.exports = img402Upload;

export {};
