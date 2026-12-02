const mongoose = require('mongoose');
const createCRUDController = require('@/controllers/middlewaresControllers/createCRUDController');

import type { Request, Response } from 'express';
import type { AuthenticatedRequest } from '@/types/common';

const ProductModel = mongoose.model('Product');
const stockService = require('@/services/stockService');

function modelController() {
  const Model = mongoose.model('InventoryStock');
  const methods = createCRUDController('InventoryStock');

  methods.create = async (req: Request, res: Response) => {
    const { product, type, quantity, reference, referenceModel, notes, unitCost } = req.body;

    if (!product) {
      return res.status(400).json({
        success: false,
        result: null,
        message: 'Product is required',
      });
    }

    try {
      const result = await stockService.adjustStock({
        productId: product,
        type,
        quantity,
        reference,
        referenceModel,
        notes,
        createdBy: (req as AuthenticatedRequest).admin?._id,
        unitCost,
      });

      return res.status(200).json({
        success: true,
        result,
        message: 'Inventory stock adjusted successfully',
      });
    } catch (error: unknown) {
      const err = error as { code?: string; message?: string };
      if (err?.code === 'INSUFFICIENT_STOCK') {
        return res.status(400).json({
          success: false,
          result: null,
          message: err?.message,
        });
      }
      if (err?.code === 'PRODUCT_NOT_FOUND' || err?.code === 'INVALID_TYPE' || err?.code === 'INVALID_QUANTITY') {
        return res.status(400).json({
          success: false,
          result: null,
          message: err?.message,
        });
      }
      return res.status(500).json({
        success: false,
        result: null,
        message: err?.message || 'Failed to adjust inventory stock',
      });
    }
  };

  // Build match conditions for search/list: supports direct fields and product name/SKU via lookup
  const buildMatch = (req: Request, filterCondition: Record<string, unknown> = {}) => {
    const query = req.query as unknown as Record<string, string | undefined>;
    const { q, fields } = query;
    const match: Record<string, any> = { removed: false, ...filterCondition };

    if (q) {
      const fieldsArray = fields ? fields.split(',') : [];
      const orConditions: Array<Record<string, { $regex: RegExp }>> = [];

      // Direct field regex matches
      for (const field of fieldsArray) {
        if (field === 'product.name' || field === 'product.sku') continue; // handled via lookup
        orConditions.push({ [field]: { $regex: new RegExp(q, 'i') } });
      }

      // If searching by product name/sku, we need lookup (handled at query level)
      const searchByProduct =
        fieldsArray.includes('product.name') || fieldsArray.includes('product.sku') || fieldsArray.length === 0;

      if (orConditions.length > 0) {
        match.$or = orConditions;
      }

      return { match, searchByProduct, q };
    }

    return { match, searchByProduct: false, q: null };
  };

  // Custom list: default sort by created desc (not 'enabled' which doesn't exist)
  // Supports searching by product name/SKU via $lookup aggregation
  methods.list = async (req: Request, res: Response) => {
    const query = req.query as unknown as Record<string, string>;
    const page = Number(query.page) || 1;
    const limit = parseInt(query.items ?? '10', 10) || 10;
    const skip = (page - 1) * limit;

    const sortBy = query.sortBy || 'created';
    const sortValue = Number(query.sortValue) || -1;
    const filter = query.filter;
    const equal = query.equal;

    let filterCondition: Record<string, unknown> = {};
    if (filter && equal !== undefined) {
      filterCondition = { [filter]: equal };
    }

    const { match, searchByProduct, q } = buildMatch(req, filterCondition);

    if (searchByProduct && q) {
      // Aggregation: lookup product, then match by product name/sku or direct fields
      const pipeline = [
        { $match: match },
        {
          $lookup: {
            from: ProductModel.collection.name,
            localField: 'product',
            foreignField: '_id',
            as: 'product',
          },
        },
        { $unwind: { path: '$product', preserveNullAndEmptyArrays: true } },
        {
          $match: {
            $or: [
              { 'product.name': { $regex: new RegExp(q, 'i') } },
              { 'product.sku': { $regex: new RegExp(q, 'i') } },
              ...(match.$or || []),
            ],
          },
        },
        { $sort: { [sortBy]: sortValue } },
        { $skip: skip },
        { $limit: limit },
      ];

      const countPipeline = [
        { $match: match },
        {
          $lookup: {
            from: ProductModel.collection.name,
            localField: 'product',
            foreignField: '_id',
            as: 'product',
          },
        },
        { $unwind: { path: '$product', preserveNullAndEmptyArrays: true } },
        {
          $match: {
            $or: [
              { 'product.name': { $regex: new RegExp(q, 'i') } },
              { 'product.sku': { $regex: new RegExp(q, 'i') } },
              ...(match.$or || []),
            ],
          },
        },
        { $count: 'count' },
      ];

      const [result, countResult] = await Promise.all([
        Model.aggregate(pipeline).exec(),
        Model.aggregate(countPipeline).exec(),
      ]);

      const count = countResult.length > 0 ? countResult[0].count : 0;
      const pages = Math.ceil(count / limit);
      const pagination = { page, pages, count };

      if (count > 0) {
        return res.status(200).json({
          success: true,
          result,
          pagination,
          message: 'Successfully found all documents',
        });
      } else {
        return res.status(203).json({
          success: true,
          result: [],
          pagination,
          message: 'Collection is Empty',
        });
      }
    }

    // Regular find (no product name search needed)
    const fieldsArray = query.fields ? query.fields.split(',') : [];
    let fields: any;
    fields = fieldsArray.length === 0 ? {} : { $or: [] };

    for (const field of fieldsArray) {
      fields.$or.push({ [field]: { $regex: new RegExp(String(query.q ?? ''), 'i') } });
    }

    const resultsPromise = Model.find({
      removed: false,
      ...filterCondition,
      ...fields,
    })
      .skip(skip)
      .limit(limit)
      .sort({ [sortBy]: sortValue })
      .populate('product', 'name sku stockQuantity minStock')
      .exec();

    const countPromise = Model.countDocuments({
      removed: false,
      ...filterCondition,
      ...fields,
    });

    const [result, count] = await Promise.all([resultsPromise, countPromise]);
    const pages = Math.ceil(count / limit);
    const pagination = { page, pages, count };

    if (count > 0) {
      return res.status(200).json({
        success: true,
        result,
        pagination,
        message: 'Successfully found all documents',
      });
    } else {
      return res.status(203).json({
        success: true,
        result: [],
        pagination,
        message: 'Collection is Empty',
      });
    }
  };

  // Custom search: supports searching by product name/SKU via $lookup
  methods.search = async (req: Request, res: Response) => {
    const query = req.query as unknown as Record<string, string>;
    const fieldsArray = query.fields ? query.fields.split(',') : ['name'];
    const q = query.q;

    if (!q || q.trim() === '') {
      return res.status(202).json({
        success: false,
        result: [],
        message: 'No document found by this request',
      });
    }

    const searchByProduct = fieldsArray.includes('product.name') || fieldsArray.includes('product.sku');

    if (searchByProduct) {
      const pipeline = [
        { $match: { removed: false } },
        {
          $lookup: {
            from: ProductModel.collection.name,
            localField: 'product',
            foreignField: '_id',
            as: 'product',
          },
        },
        { $unwind: { path: '$product', preserveNullAndEmptyArrays: true } },
        {
          $match: {
            $or: [
              { 'product.name': { $regex: new RegExp(q, 'i') } },
              { 'product.sku': { $regex: new RegExp(q, 'i') } },
            ],
          },
        },
        { $limit: 20 },
      ];

      const results = await Model.aggregate(pipeline).exec();

      if (results.length >= 1) {
        return res.status(200).json({
          success: true,
          result: results,
          message: 'Successfully found all documents',
        });
      } else {
        return res.status(202).json({
          success: false,
          result: [],
          message: 'No document found by this request',
        });
      }
    }

    // Direct field search
    const fields: { $or: Array<Record<string, unknown>> } = { $or: [] };
    for (const field of fieldsArray) {
      fields.$or.push({ [field]: { $regex: new RegExp(q, 'i') } });
    }

    let results = await Model.find({ ...fields, removed: false }).limit(20).exec();

    if (results.length >= 1) {
      return res.status(200).json({
        success: true,
        result: results,
        message: 'Successfully found all documents',
      });
    } else {
      return res.status(202).json({
        success: false,
        result: [],
        message: 'No document found by this request',
      });
    }
  };

  // Custom summary: total movements, stock in, stock out, adjustments
  methods.summary = async (req: Request, res: Response) => {
    const [total, stockIn, stockOut, adjustments] = await Promise.all([
      Model.countDocuments({ removed: false }),
      Model.countDocuments({ removed: false, type: 'in' }),
      Model.countDocuments({ removed: false, type: 'out' }),
      Model.countDocuments({ removed: false, type: 'adjustment' }),
    ]);

    return res.status(200).json({
      success: true,
      result: { total, stockIn, stockOut, adjustments },
      message: 'Successfully get inventory stock summary',
    });
  };

  return methods;
}

module.exports = modelController();

export {};
