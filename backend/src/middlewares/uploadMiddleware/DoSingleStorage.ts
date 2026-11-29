const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '..', '..', '.env') });
require('dotenv').config({ path: path.join(__dirname, '..', '..', '..', '.env.local') });

const { slugify } = require('transliteration');
const fileFilterMiddleware = require('./utils/fileFilterMiddleware');

const { S3Client, PutObjectCommand } = require('@aws-sdk/client-s3');

import type { Request, Response, NextFunction } from 'express';

const secretAccessKey = process.env.DO_SPACES_SECRET;
const accessKeyId = process.env.DO_SPACES_KEY;
const endpoint = 'https://' + process.env.DO_SPACES_URL;
const region = process.env.REGION;

const clientParams = {
  endpoint: endpoint,
  region: region,
  credentials: {
    accessKeyId,
    secretAccessKey,
  },
};

const DoSingleStorage = ({
  entity,
  fileType = 'default',
  uploadFieldName = 'file',
  fieldName = 'file',
}: {
  entity: string;
  fileType?: string;
  uploadFieldName?: string;
  fieldName?: string;
}) => {
  return async function (req: Request, res: Response, next: NextFunction) {
    const files = (req as unknown as Record<string, unknown>).files as
      | { file?: { mimetype?: string; name?: string; data?: Buffer } }
      | undefined;
    if (!files || Object.keys(files)?.length === 0 || !files?.file) {
      (req.body as Record<string, unknown>)[fieldName] = null;
      next();
    } else {
      const s3Client = new S3Client(clientParams);

      try {
        if (!fileFilterMiddleware({ type: fileType, mimetype: files.file.mimetype })) {
          // skip upload if File type not supported
          throw new Error('Uploaded file type not supported');
          // next();
        }
        let fileExtension = path.extname(files.file?.name ?? '');
        const fileNameWithoutExt = path.parse(files.file?.name ?? '').name;

        let uniqueFileID = Math.random().toString(36).slice(2, 7); // generates unique ID of length 5

        let originalname = '';
        if (req.body.seotitle) {
          originalname = slugify(String(req.body.seotitle).toLocaleLowerCase()); // convert any language to English characters
        } else {
          originalname = slugify(fileNameWithoutExt.toLocaleLowerCase()); // convert any language to English characters
        }

        let _fileName = `${originalname}-${uniqueFileID}${fileExtension}`;

        const filePath = `public/uploads/${entity}/${_fileName}`;

        let uploadParams = {
          Key: `${filePath}`,
          Bucket: process.env.DO_SPACES_NAME,
          ACL: 'public-read',
          Body: files.file?.data,
        };
        const command = new PutObjectCommand(uploadParams);
        const s3response = await s3Client.send(command);

        if (s3response.$metadata.httpStatusCode === 200) {
          // saving file name and extension in request upload object
          (req as unknown as Record<string, unknown>).upload = {
            fileName: _fileName,
            fieldExt: fileExtension,
            entity: entity,
            fieldName: fieldName,
            fileType: fileType,
            filePath: filePath,
          };

          (req.body as Record<string, unknown>)[fieldName] = filePath;
          next();
        }
      } catch (error: unknown) {
        return res.status(403).json({
          success: false,
          result: null,
          controller: 'DoSingleStorage.js',
          message: 'Error on uploading file',
        });
      }
    }
  };
};

module.exports = DoSingleStorage;

export {};
