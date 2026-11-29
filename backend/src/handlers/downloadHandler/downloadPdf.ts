const custom = require('@/controllers/pdfController');
const mongoose = require('mongoose');
const path = require('path');

import type { Request, Response } from 'express';

const downloadPdf = async (
  req: Request,
  res: Response,
  { directory, id }: { directory: string; id: string }
) => {
  try {
    const modelName = directory.slice(0, 1).toUpperCase() + directory.slice(1);
    if (mongoose.models[modelName]) {
      const Model = mongoose.model(modelName);
      const result = await Model.findOne({
        _id: id,
      }).exec();

      // Throw error if no result
      if (!result) {
        throw { name: 'ValidationError' };
      }

      // Continue process if result is returned

      const fileId = modelName.toLowerCase() + '-' + result._id + '.pdf';
      const folderPath = modelName.toLowerCase();
      const targetLocation = path.join(__dirname, '../../public/download', folderPath, fileId);
      await custom.generatePdf(
        modelName,
        { filename: folderPath, format: 'A4', targetLocation },
        result,
        async () => {
          return res.download(targetLocation, (error: unknown) => {
            if (error)
              return res.status(500).json({
                success: false,
                result: null,
                message: "Couldn't find file",
                error: (error as { message?: string }).message,
              });
          });
        }
      );
    } else {
      return res.status(404).json({
        success: false,
        result: null,
        message: `Model '${modelName}' does not exist`,
      });
    }
  } catch (error: unknown) {
    const err = error as { name?: string; message?: string };
    // If error is thrown by Mongoose due to required validations
    if (err?.name === 'ValidationError') {
      return res.status(400).json({
        success: false,
        result: null,
        error: err.message,
        message: 'Required fields are not supplied',
      });
    } else if (err?.name === 'BSONTypeError') {
      // If error is thrown by Mongoose due to invalid ID
      return res.status(400).json({
        success: false,
        result: null,
        error: err.message,
        message: 'Invalid ID',
      });
    } else {
      // Server Error
      return res.status(500).json({
        success: false,
        result: null,
        error: err?.message,
        message: err?.message,
        controller: 'downloadPDF.js',
      });
    }
  }
};

module.exports = downloadPdf;

export {};
