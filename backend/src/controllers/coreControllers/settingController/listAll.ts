const mongoose = require('mongoose');
const Model = mongoose.model('Setting');

import type { Request, Response } from 'express';

const listAll = async (req: Request, res: Response) => {
  const sort = (req.query.sort as string) || 'desc';

  //  Query the database for a list of all results
  const result = await Model.find({
    removed: false,
    isPrivate: false,
  }).sort({ created: sort });

  if (result.length > 0) {
    return res.status(200).json({
      success: true,
      result,
      message: 'Successfully found all documents',
    });
  } else {
    return res.status(203).json({
      success: false,
      result: [],
      message: 'Collection is Empty',
    });
  }
};

module.exports = listAll;

export {};
