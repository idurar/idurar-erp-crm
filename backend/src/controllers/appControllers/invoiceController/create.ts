const mongoose = require('mongoose');

const Model = mongoose.model('Invoice');
const ProductModel = mongoose.model('Product');

const { calculate } = require('@/helpers');
const { increaseBySettingKey } = require('@/middlewares/settings');
const stockService = require('@/services/stockService');
const schema = require('./schemaValidate');

import type { Request, Response } from 'express';
import type { AuthenticatedRequest } from '@/types/common';

const create = async (req: Request, res: Response) => {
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

  const { items = [], taxRate = 0, discount = 0, status = 'draft' } = value;

  // default
  let subTotal = 0;
  let taxTotal = 0;
  let total = 0;

  const processedItems = [];

  // Calculate the items array with subTotal, total, taxTotal and resolve products
  for (const item of items) {
    let itemName = item.itemName || '';
    let price = item.price || 0;
    let productSnapshot = null;
    let productId = null;

    // Resolve selected product: auto-fill name/price from product and snapshot it
    const productRef = item.product?._id || item.product;
    if (productRef) {
      const product = await ProductModel.findOne({ _id: productRef, removed: false }).exec();
      if (product) {
        productId = product._id;
        itemName = itemName || product.name;
        price = item.price !== undefined && item.price !== null ? item.price : product.price;
        productSnapshot = { name: product.name, price: product.price };
      }
    }

    const quantity = item.quantity || 1;
    const itemTotal = calculate.multiply(quantity, price);

    // Overselling protection: ensure enough *available* stock
    // (stockQuantity - reservedQuantity) for selected products.
    // The final atomic guard lives in stockService (deduct/reserve).
    if (productId) {
      const productCheck = await ProductModel.findOne({ _id: productId, removed: false }).exec();
      if (!productCheck) {
        return res.status(400).json({
          success: false,
          result: null,
          message: `Product not found: ${itemName}`,
        });
      }
      if (productCheck.trackStock) {
        const available =
          (productCheck.stockQuantity || 0) - (productCheck.reservedQuantity || 0);
        if (available < quantity && !productCheck.allowBackorder) {
          return res.status(400).json({
            success: false,
            result: null,
            message: `Insufficient stock for "${itemName}". Available: ${available}, Requested: ${quantity}`,
          });
        }
      }
    }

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

  taxTotal = calculate.multiply(subTotal, taxRate / 100);
  total = calculate.add(subTotal, taxTotal);

  body['subTotal'] = subTotal;
  body['taxTotal'] = taxTotal;
  body['total'] = total;
  body['items'] = processedItems;

  let paymentStatus = calculate.sub(total, discount) === 0 ? 'paid' : 'unpaid';

  body['paymentStatus'] = paymentStatus;
  body['createdBy'] = (req as AuthenticatedRequest).admin?._id;

  // Atomically reserve the next invoice number BEFORE saving so concurrent
  // requests can never collide on the same number.
  const invoiceNumberSetting = await increaseBySettingKey({
    settingKey: 'last_invoice_number',
  });
  const nextInvoiceNumber = Number(invoiceNumberSetting) || 1;
  const currentYear = new Date().getFullYear();
  body['number'] = nextInvoiceNumber;
  body['year'] = currentYear;
  body['date'] = body.date ? new Date(body.date) : new Date();
  body['expiredDate'] = body.expiredDate
    ? new Date(body.expiredDate)
    : new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);

  // Creating a new document in the collection
  const result = await new Model(body).save();
  const fileId = 'invoice-' + result._id + '.pdf';
  const updateResult = await Model.findOneAndUpdate(
    { _id: result._id },
    { pdf: fileId },
    {
      new: true,
    }
  ).exec();

  // Reserve (draft) or deduct (confirmed) stock and record inventory movements.
  // Draft invoices commit reservedQuantity without touching on-hand stock;
  // confirmed invoices decrement stockQuantity atomically (prevents overselling).
  for (const item of processedItems) {
    if (item.product && item.quantity) {
      const movementNotes = `Stock for invoice ${result.number || result._id}`;
      if (status === 'draft') {
        await stockService.reserveStock({
          productId: item.product,
          quantity: item.quantity,
          reference: result._id.toString(),
          referenceModel: 'Invoice',
          notes: `${movementNotes} (reserved)`,
          createdBy: (req as AuthenticatedRequest).admin?._id,
        });
      } else {
        await stockService.deductStock({
          productId: item.product,
          quantity: item.quantity,
          reference: result._id.toString(),
          referenceModel: 'Invoice',
          notes: movementNotes,
          createdBy: (req as AuthenticatedRequest).admin?._id,
        });
      }
    }
  }

  // Returning successfull response
  return res.status(200).json({
    success: true,
    result: updateResult,
    message: 'Invoice created successfully',
  });
};

module.exports = create;

export {};
