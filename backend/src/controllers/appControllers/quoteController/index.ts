const mongoose = require('mongoose');
const createCRUDController = require('@/controllers/middlewaresControllers/createCRUDController');

const ProductModel = mongoose.model('Product');

const { calculate } = require('@/helpers');
const { increaseBySettingKey } = require('@/middlewares/settings');
const schema = require('./schemaValidate');

import type { Request, Response } from 'express';
import type { AuthenticatedRequest } from '@/types/common';

const resolveProductRef = (item: { product?: { _id: string } | string }) => {
  const ref = item.product;
  return typeof ref === 'object' && ref ? ref._id : ref;
};

// Helper: resolve products in items, auto-fill name/price, and snapshot.
// Quotes are proposals and do NOT affect product stock. Stock is only moved
// when a quote is converted into a confirmed invoice.
const processItems = async (
  items: Array<{
    product?: { _id: string } | string;
    quantity?: number;
    itemName?: string;
    price?: number;
    description?: string;
  }>
) => {
  let subTotal = 0;
  const processedItems = [];

  for (const item of items) {
    const quantity = item.quantity || 1;
    let itemName = item.itemName || '';
    let price = item.price || 0;
    let productSnapshot = null;
    let productId = null;

    const productRef = resolveProductRef(item);
    if (productRef) {
      const product = await ProductModel.findOne({ _id: productRef, removed: false }).exec();
      if (product) {
        productId = product._id;
        itemName = itemName || product.name;
        price = item.price !== undefined && item.price !== null ? item.price : product.price;
        productSnapshot = { name: product.name, price: product.price };
      }
    }

    const itemTotal = calculate.multiply(quantity, price);

    processedItems.push({
      product: productId,
      productSnapshot,
      itemName,
      description: item.description || '',
      quantity,
      price,
      total: itemTotal,
    });

    subTotal = calculate.add(subTotal, itemTotal);
  }

  return { processedItems, subTotal };
};

function modelController() {
  const Model = mongoose.model('Quote');
  const methods = createCRUDController('Quote');

  methods.create = async (req: Request, res: Response) => {
    let body = req.body;

    const { error, value } = schema.validate(body);
    if (error) {
      const { details } = error;
      return res.status(400).json({
        success: false,
        result: null,
        message: details[0]?.message,
      });
    }

    const { items = [], taxRate = 0, discount = 0 } = value;

    if (items.length === 0) {
      return res.status(400).json({
        success: false,
        result: null,
        message: 'Items cannot be empty',
      });
    }

    let { processedItems, subTotal } = await processItems(items);

    const taxTotal = calculate.multiply(subTotal, taxRate / 100);
    const total = calculate.add(subTotal, taxTotal);

    body['subTotal'] = subTotal;
    body['taxTotal'] = taxTotal;
    body['total'] = total;
    body['items'] = processedItems;

    let paymentStatus = calculate.sub(total, discount) === 0 ? 'paid' : 'unpaid';
    body['paymentStatus'] = paymentStatus;
    body['createdBy'] = (req as AuthenticatedRequest).admin?._id;

    const result = await new Model(body).save();
    const fileId = 'quote-' + result._id + '.pdf';
    await Model.findOneAndUpdate(
      { _id: result._id },
      { pdf: fileId },
      { new: true }
    ).exec();

    // Quotes are proposals: they do not deduct product stock.
    // Stock is moved when the quote is converted to a confirmed invoice.

    increaseBySettingKey({ settingKey: 'last_quote_number' });

    return res.status(200).json({
      success: true,
      result,
      message: 'Quote created successfully',
    });
  };

  methods.update = async (req: Request, res: Response) => {
    let body = req.body;

    const { error, value } = schema.validate(body);
    if (error) {
      const { details } = error;
      return res.status(400).json({
        success: false,
        result: null,
        message: details[0]?.message,
      });
    }

    const previousQuote = await Model.findOne({ _id: req.params.id, removed: false });
    if (!previousQuote) {
      return res.status(404).json({
        success: false,
        result: null,
        message: 'No document found ',
      });
    }

    const { items = [], taxRate = 0, discount = 0 } = req.body;
    if (items.length === 0) {
      return res.status(400).json({
        success: false,
        result: null,
        message: 'Items cannot be empty',
      });
    }

    let { processedItems, subTotal } = await processItems(items);

    const taxTotal = calculate.multiply(subTotal, taxRate / 100);
    const total = calculate.add(subTotal, taxTotal);

    body['subTotal'] = subTotal;
    body['taxTotal'] = taxTotal;
    body['total'] = total;
    body['items'] = processedItems;
    body['pdf'] = 'quote-' + req.params.id + '.pdf';
    if (body.hasOwnProperty('currency')) {
      delete body.currency;
    }

    let paymentStatus =
      calculate.sub(total, discount) === 0 ? 'paid' : 'unpaid';
    body['paymentStatus'] = paymentStatus;

    const result = await Model.findOneAndUpdate(
      { _id: req.params.id, removed: false },
      body,
      { new: true }
    ).exec();

    // Quotes are proposals: they do not deduct or restore product stock.
    // Stock is moved when the quote is converted to a confirmed invoice.

    return res.status(200).json({
      success: true,
      result,
      message: 'Quote updated successfully',
    });
  };

  methods.delete = async (req: Request, res: Response) => {
    const deletedQuote = await Model.findOneAndUpdate(
      { _id: req.params.id, removed: false },
      { $set: { removed: true } }
    ).exec();

    if (!deletedQuote) {
      return res.status(404).json({
        success: false,
        result: null,
        message: 'Quote not found',
      });
    }

    // Restore stock
    // Quotes are proposals: they never affected product stock, so nothing to restore.

    return res.status(200).json({
      success: true,
      result: deletedQuote,
      message: 'Quote deleted successfully',
    });
  };

  methods.mail = async (req: Request, res: Response) => {
    return res.status(200).json({
      success: false,
      result: null,
      message: 'Please Upgrade to Premium Version for Email Feature',
    });
  };

  methods.convert = async (req: Request, res: Response) => {
    return res.status(200).json({
      success: false,
      result: null,
      message: 'Convert to Invoice not implemented',
    });
  };

  return methods;
}

module.exports = modelController();

export {};
