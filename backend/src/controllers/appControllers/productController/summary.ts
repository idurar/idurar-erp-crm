const mongoose = require('mongoose');

import type { Request, Response } from 'express';

const summary = async (Model: any, req: Request, res: Response) => {
  const [
    total,
    lowStock,
    outOfStock,
    stockAggregates,
  ] = await Promise.all([
    Model.countDocuments({ removed: false }),
    Model.countDocuments({
      removed: false,
      $expr: { $lte: ['$stockQuantity', '$minStock'] },
    }),
    Model.countDocuments({ removed: false, stockQuantity: 0 }),
    Model.aggregate([
      { $match: { removed: false } },
      {
        $group: {
          _id: null,
          totalStockQuantity: { $sum: '$stockQuantity' },
          totalReservedQuantity: { $sum: '$reservedQuantity' },
          totalStockValue: {
            $sum: {
              $multiply: ['$stockQuantity', { $ifNull: ['$costPrice', 0] }],
            },
          },
          trackStockCount: {
            $sum: { $cond: ['$trackStock', 1, 0] },
          },
        },
      },
    ]),
  ]);

  const aggregates = stockAggregates[0] || {};

  return res.status(200).json({
    success: true,
    result: {
      total,
      lowStock,
      outOfStock,
      totalStockQuantity: aggregates.totalStockQuantity || 0,
      totalReservedQuantity: aggregates.totalReservedQuantity || 0,
      totalAvailableQuantity:
        (aggregates.totalStockQuantity || 0) -
        (aggregates.totalReservedQuantity || 0),
      totalStockValue: aggregates.totalStockValue || 0,
      trackStockCount: aggregates.trackStockCount || 0,
    },
    message: 'Successfully get product summary',
  });
};

module.exports = summary;

export {};
