const mongoose = require('mongoose');

const Model = mongoose.model('Invoice');
const ProductModel = mongoose.model('Product');

const custom = require('@/controllers/pdfController');

const { calculate } = require('@/helpers');
const stockService = require('@/services/stockService');
const schema = require('./schemaValidate');

const resolveProductRef = (item: { product?: { _id: string } | string }) => {
  const ref = item.product;
  return typeof ref === 'object' && ref ? ref._id : ref;
};

import type { Request, Response } from 'express';
import type { AuthenticatedRequest } from '@/types/common';

const update = async (req: Request, res: Response) => {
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

  const previousInvoice = await Model.findOne({
    _id: req.params.id,
    removed: false,
  });

  if (!previousInvoice) {
    return res.status(404).json({
      success: false,
      result: null,
      message: 'No document found ',
    });
  }

  const { credit } = previousInvoice;

  const newStatus = (value && value.status) || previousInvoice.status;

  const { items = [], taxRate = 0, discount = 0 } = value;

  if (items.length === 0) {
    return res.status(400).json({
      success: false,
      result: null,
      message: 'Items cannot be empty',
    });
  }

  // default
  let subTotal = 0;
  let taxTotal = 0;
  let total = 0;

  const processedItems = [];

  // Calculate the items array with subTotal, total, taxTotal and resolve products
  for (const item of items) {
    const quantity = item.quantity || 1;
    let itemName = item.itemName || '';
    let price = item.price || 0;
    let productSnapshot = null;
    let productId = null;

    // Resolve selected product: auto-fill name/price from product and snapshot it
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

  taxTotal = calculate.multiply(subTotal, taxRate / 100);
  total = calculate.add(subTotal, taxTotal);

  body['subTotal'] = subTotal;
  body['taxTotal'] = taxTotal;
  body['total'] = total;
  body['items'] = processedItems;
  body['pdf'] = 'invoice-' + req.params.id + '.pdf';
  if (body.hasOwnProperty('currency')) {
    delete body.currency;
  }

  let paymentStatus =
    calculate.sub(total, discount) === credit ? 'paid' : credit > 0 ? 'partially' : 'unpaid';
  body['paymentStatus'] = paymentStatus;
  body['updated'] = new Date();

  const result = await Model.findOneAndUpdate({ _id: req.params.id, removed: false }, body, {
    new: true, // return the new result instead of the old one
  }).exec();

  // Reverse previous stock actions based on the previous invoice status.
  // Draft invoices reserved stock; confirmed invoices deducted stock.
  const previousItems = previousInvoice.items || [];
  for (const oldItem of previousItems) {
    const oldProductRef = resolveProductRef(oldItem);
    if (oldProductRef && oldItem.quantity) {
      if (previousInvoice.status === 'draft') {
        await stockService.releaseStock({
          productId: oldProductRef,
          quantity: oldItem.quantity,
          reference: previousInvoice._id.toString(),
          referenceModel: 'Invoice',
          notes: `Stock reservation released (invoice update) ${previousInvoice.number || previousInvoice._id}`,
          createdBy: (req as AuthenticatedRequest).admin?._id,
        });
      } else {
        await stockService.restoreStock({
          productId: oldProductRef,
          quantity: oldItem.quantity,
          reference: previousInvoice._id.toString(),
          referenceModel: 'Invoice',
          notes: `Stock in (reversal) for invoice ${previousInvoice.number || previousInvoice._id} on update`,
          createdBy: (req as AuthenticatedRequest).admin?._id,
        });
      }
    }
  }

  // Apply new stock actions based on the new invoice status.
  for (const item of processedItems) {
    if (item.product && item.quantity) {
      const movementNotes = `Stock for invoice ${result.number || result._id}`;
      if (newStatus === 'draft') {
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
    result,
    message: 'we update this document ',
  });
};

module.exports = update;

export {};
