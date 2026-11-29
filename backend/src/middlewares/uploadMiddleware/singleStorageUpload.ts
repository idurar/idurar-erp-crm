const multer = require('multer');
const path = require('path');
const { slugify } = require('transliteration');

const fileFilter = require('./utils/LocalfileFilter');

import type { Request } from 'express';

type MulterFile = { originalname: string; mimetype?: string };
type MulterCallback = (error: unknown, ...args: any[]) => void;

const singleStorageUpload = ({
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
  var diskStorage = multer.diskStorage({
    destination: (req: Request, file: MulterFile, cb: MulterCallback) => {
      cb(null as unknown, path.join(__dirname, '../../public/uploads', entity));
    },
    filename: (req: Request, file: MulterFile, cb: MulterCallback) => {
      try {
        // fetching the file extension of the uploaded file
        let fileExtension = path.extname(file.originalname);
        let uniqueFileID = Math.random().toString(36).slice(2, 7); // generates unique ID of length 5

        let originalname = '';
        if (req.body.seotitle) {
          originalname = slugify(String(req.body.seotitle).toLocaleLowerCase()); // convert any language to English characters
        } else {
          originalname = slugify(file.originalname.split('.')[0].toLocaleLowerCase()); // convert any language to English characters
        }

        let _fileName = `${originalname}-${uniqueFileID}${fileExtension}`;

        const filePath = `public/uploads/${entity}/${_fileName}`;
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

        cb(null as unknown, _fileName);
      } catch (error: unknown) {
        cb(error); // pass the error to the callback
      }
    },
  });

  let filterType = fileFilter(fileType);

  const multerStorage = multer({ storage: diskStorage, fileFilter: filterType }).single('file');
  return multerStorage;
};

module.exports = singleStorageUpload;

export {};
