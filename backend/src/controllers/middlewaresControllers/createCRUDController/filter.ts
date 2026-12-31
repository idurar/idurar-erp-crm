const { buildFilterCondition } = require('@/utils/queryParams');

import type { Request, Response } from 'express';

const filter = async (Model: any, req: Request, res: Response) => {
  if (req.query.filter === undefined || req.query.equal === undefined) {
    return res.status(403).json({
      success: false,
      result: null,
      message: 'filter not provided correctly',
    });
  }
  const filterCondition = buildFilterCondition(Model, req.query.filter, req.query.equal);
  if (!filterCondition) {
    return res.status(400).json({
      success: false,
      result: null,
      message: 'Invalid filter',
    });
  }
  const result = await Model.find({
    ...filterCondition,
    removed: false,
  }).exec();
  if (!result) {
    return res.status(404).json({
      success: false,
      result: null,
      message: 'No document found ',
    });
  } else {
    // Return success resposne
    return res.status(200).json({
      success: true,
      result,
      message: 'Successfully found all documents  ',
    });
  }
};

module.exports = filter;

export {};
