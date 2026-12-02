const express = require('express');
const router = express.Router();

import type { Request, Response } from 'express';

const path = require('path');
const { isPathInside } = require('../../utils/is-path-inside');

router.route('/:subPath/:directory/:file').get(function (req: Request, res: Response) {
  try {
    const { subPath, directory, file } = req.params;

    // Decode each parameter separately
    const decodedSubPath = decodeURIComponent(String(subPath));
    const decodedDirectory = decodeURIComponent(String(directory));
    const decodedFile = decodeURIComponent(String(file));

    // Define the trusted root directory
    const rootDir = path.join(__dirname, '../../public');

    // Safely join the decoded path segments
    const relativePath = path.join(decodedSubPath, decodedDirectory, decodedFile);
    const absolutePath = path.join(rootDir, relativePath);

    // Check if the resulting path stays inside rootDir
    if (!isPathInside(absolutePath, rootDir)) {
      return res.status(400).json({
        success: false,
        error: 'Invalid filepath',
      });
    }

    return res.sendFile(absolutePath, (error: unknown) => {
      if (error) {
        return res.status(404).json({
          success: false,
          result: null,
          message: 'we could not find : ' + file,
        });
      }
    });
  } catch (error: unknown) {
    const err = error as { message?: string };
    return res.status(503).json({
      success: false,
      result: null,
      message: err?.message,
      error: err,
    });
  }
});

module.exports = router;

export {};
