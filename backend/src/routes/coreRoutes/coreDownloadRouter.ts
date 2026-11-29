const downloadPdf = require('@/handlers/downloadHandler/downloadPdf');
const express = require('express');

import type { Request, Response } from 'express';

const router = express.Router();

router.route('/:directory/:file').get(function (req: Request, res: Response) {
  try {
    const { directory, file } = req.params;
    const id = file.slice(directory.length + 1).slice(0, -4); // extract id from file name
    downloadPdf(req, res, { directory, id });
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
