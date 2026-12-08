const mongoose = require('mongoose');
const createCRUDController = require('@/controllers/middlewaresControllers/createCRUDController');

const ProductModel = mongoose.model('Product');
const InvoiceModel = mongoose.model('Invoice');
const ClientModel = mongoose.model('Client');

const { calculate } = require('@/helpers');
const { increaseBySettingKey } = require('@/middlewares/settings');
const stockService = require('@/services/stockService');
const schema = require('./schemaValidate');

import type { Request, Response } from 'express';
import type { AuthenticatedRequest } from '@/types/common';

const resolveProductRef = (item: { product?: { _id: string } | string }) => {
  const ref = item.product;
  return typeof ref === 'object' && ref ? ref._id : ref;
};

// Helper: resolve products in items, auto-fill name/price, and snapshot.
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
  const Model = mongoose.model('SalesOrder');
  const methods = createCRUDController('SalesOrder');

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

    const { items = [], taxRate = 0, discount = 0, status = 'draft' } = value;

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

    body['createdBy'] = (req as AuthenticatedRequest).admin?._id;

    // Atomically reserve the next sales order number BEFORE saving so
    // concurrent requests can never collide on the same number.
    const nextSONumber = await increaseBySettingKey({
      settingKey: 'last_sales_order_number',
    });
    const currentYear = new Date().getFullYear();
    body['number'] = Number(nextSONumber) || 1;
    body['year'] = currentYear;

    // Creating a new document in the collection
    const result = await new Model(body).save();

    // Reserve stock for draft/pending, deduct for confirmed+
    for (const item of processedItems) {
      if (item.product && item.quantity) {
        const movementNotes = `Stock for sales order ${result.number || result._id}`;
        if (['draft', 'pending'].includes(status)) {
          await stockService.reserveStock({
            productId: item.product,
            quantity: item.quantity,
            reference: result._id.toString(),
            referenceModel: 'SalesOrder',
            notes: `${movementNotes} (reserved)`,
            createdBy: (req as AuthenticatedRequest).admin?._id,
          });
        } else if (['confirmed', 'shipped', 'delivered'].includes(status)) {
          await stockService.deductStock({
            productId: item.product,
            quantity: item.quantity,
            reference: result._id.toString(),
            referenceModel: 'SalesOrder',
            notes: movementNotes,
            createdBy: (req as AuthenticatedRequest).admin?._id,
          });
        }
      }
    }

    return res.status(200).json({
      success: true,
      result,
      message: 'Sales Order created successfully',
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

    const previousOrder = await Model.findOne({ _id: req.params.id, removed: false });
    if (!previousOrder) {
      return res.status(404).json({
        success: false,
        result: null,
        message: 'No document found',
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

    const newStatus = (value && value.status) || previousOrder.status;

    let { processedItems, subTotal } = await processItems(items);

    const taxTotal = calculate.multiply(subTotal, taxRate / 100);
    const total = calculate.add(subTotal, taxTotal);

    body['subTotal'] = subTotal;
    body['taxTotal'] = taxTotal;
    body['total'] = total;
    body['items'] = processedItems;

    const result = await Model.findOneAndUpdate({ _id: req.params.id, removed: false }, body, {
      new: true,
    }).exec();

    // Reverse previous stock actions
    const previousItems = previousOrder.items || [];
    for (const oldItem of previousItems) {
      const oldProductRef = resolveProductRef(oldItem);
      if (oldProductRef && oldItem.quantity) {
        if (['draft', 'pending', 'cancelled'].includes(previousOrder.status)) {
          await stockService.releaseStock({
            productId: oldProductRef,
            quantity: oldItem.quantity,
            reference: previousOrder._id.toString(),
            referenceModel: 'SalesOrder',
            notes: `Stock reservation released (sales order update) ${previousOrder.number || previousOrder._id}`,
            createdBy: (req as AuthenticatedRequest).admin?._id,
          });
        } else if (['confirmed', 'shipped', 'delivered'].includes(previousOrder.status)) {
          await stockService.restoreStock({
            productId: oldProductRef,
            quantity: oldItem.quantity,
            reference: previousOrder._id.toString(),
            referenceModel: 'SalesOrder',
            notes: `Stock restored (sales order update) ${previousOrder.number || previousOrder._id}`,
            createdBy: (req as AuthenticatedRequest).admin?._id,
          });
        }
      }
    }

    // Apply new stock actions
    for (const item of processedItems) {
      if (item.product && item.quantity) {
        const movementNotes = `Stock for sales order ${result.number || result._id}`;
        if (['draft', 'pending'].includes(newStatus)) {
          await stockService.reserveStock({
            productId: item.product,
            quantity: item.quantity,
            reference: result._id.toString(),
            referenceModel: 'SalesOrder',
            notes: `${movementNotes} (reserved)`,
            createdBy: (req as AuthenticatedRequest).admin?._id,
          });
        } else if (['confirmed', 'shipped', 'delivered'].includes(newStatus)) {
          await stockService.deductStock({
            productId: item.product,
            quantity: item.quantity,
            reference: result._id.toString(),
            referenceModel: 'SalesOrder',
            notes: movementNotes,
            createdBy: (req as AuthenticatedRequest).admin?._id,
          });
        }
      }
    }

    return res.status(200).json({
      success: true,
      result,
      message: 'Sales Order updated successfully',
    });
  };

  methods.delete = async (req: Request, res: Response) => {
    const deletedOrder = await Model.findOneAndUpdate(
      { _id: req.params.id, removed: false },
      { $set: { removed: true } }
    ).exec();

    if (!deletedOrder) {
      return res.status(404).json({
        success: false,
        result: null,
        message: 'Sales Order not found',
      });
    }

    // Reverse stock based on status at deletion time
    const items = deletedOrder.items || [];
    for (const item of items) {
      const productRef = resolveProductRef(item);
      if (productRef && item.quantity) {
        try {
          if (['draft', 'pending'].includes(deletedOrder.status)) {
            await stockService.releaseStock({
              productId: productRef,
              quantity: item.quantity,
              reference: deletedOrder._id.toString(),
              referenceModel: 'SalesOrder',
              notes: `Stock reservation released (sales order deleted) ${deletedOrder.number || deletedOrder._id}`,
              createdBy: (req as AuthenticatedRequest).admin?._id,
            });
          } else if (['confirmed', 'shipped', 'delivered'].includes(deletedOrder.status)) {
            await stockService.restoreStock({
              productId: productRef,
              quantity: item.quantity,
              reference: deletedOrder._id.toString(),
              referenceModel: 'SalesOrder',
              notes: `Stock restored (sales order deleted) ${deletedOrder.number || deletedOrder._id}`,
              createdBy: (req as AuthenticatedRequest).admin?._id,
            });
          }
        } catch (error: unknown) {
          const err = error as { message?: string };
          console.error('Stock reversal failed on sales order delete:', err?.message);
        }
      }
    }

    return res.status(200).json({
      success: true,
      result: deletedOrder,
      message: 'Sales Order deleted successfully',
    });
  };

  // Convert Sales Order to Invoice
  methods.convert = async (req: Request, res: Response) => {
    const salesOrder = await Model.findOne({ _id: req.params.id, removed: false }).populate('items.product').exec();
    if (!salesOrder) {
      return res.status(404).json({
        success: false,
        result: null,
        message: 'Sales Order not found',
      });
    }

    if (salesOrder.status === 'invoiced') {
      return res.status(400).json({
        success: false,
        result: null,
        message: 'Sales Order already converted to Invoice',
      });
    }

    if (salesOrder.status === 'cancelled') {
      return res.status(400).json({
        success: false,
        result: null,
        message: 'Cannot convert cancelled Sales Order',
      });
    }

    // If draft/pending, confirm reservation to deduction
    if (['draft', 'pending'].includes(salesOrder.status)) {
      for (const item of salesOrder.items) {
        const productRef = resolveProductRef(item);
        if (productRef && item.quantity) {
          await stockService.confirmReservation({
            productId: productRef,
            quantity: item.quantity,
            reference: salesOrder._id.toString(),
            referenceModel: 'SalesOrder',
            notes: `Stock confirmed from sales order ${salesOrder.number || salesOrder._id}`,
            createdBy: (req as AuthenticatedRequest).admin?._id,
          });
        }
      }
    }

    // Create Invoice from Sales Order
    const nextInvoiceNumber = await increaseBySettingKey({
      settingKey: 'last_invoice_number',
    });
    const currentYear = new Date().getFullYear();

    const invoiceItems = salesOrder.items.map((item: any) => {
      const mapped: any = {
        product: item.product?._id || item.product,
        itemName: item.itemName,
        description: item.description,
        quantity: item.quantity,
        price: item.price,
        total: item.total,
      };
      if (item.productSnapshot && item.productSnapshot.name) {
        mapped.productSnapshot = item.productSnapshot;
      }
      return mapped;
    });

    const invoice = await new InvoiceModel({
      createdBy: salesOrder.createdBy,
      date: new Date(),
      expiredDate: salesOrder.expiredDate || new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
      client: salesOrder.client,
      items: invoiceItems,
      taxRate: salesOrder.taxRate,
      subTotal: salesOrder.subTotal,
      taxTotal: salesOrder.taxTotal,
      total: salesOrder.total,
      currency: salesOrder.currency,
      discount: salesOrder.discount,
      status: 'pending',
      notes: salesOrder.notes,
      number: nextInvoiceNumber,
      year: currentYear,
    }).save();

    // Update Sales Order status
    await Model.findOneAndUpdate(
      { _id: req.params.id, removed: false },
      { status: 'invoiced', convertedInvoice: invoice._id }
    ).exec();

    return res.status(200).json({
      success: true,
      result: invoice,
      message: 'Sales Order converted to Invoice successfully',
    });
  };

  methods.mail = async (req: Request, res: Response) => {
    return res.status(200).json({
      success: false,
      result: null,
      message: 'Please Upgrade to Premium Version for Email Feature',
    });
  };

  methods.summary = async (req: Request, res: Response) => {
    const [total, draft, pending, confirmed, shipped, delivered, cancelled, invoiced] = await Promise.all([
      Model.countDocuments({ removed: false }),
      Model.countDocuments({ removed: false, status: 'draft' }),
      Model.countDocuments({ removed: false, status: 'pending' }),
      Model.countDocuments({ removed: false, status: 'confirmed' }),
      Model.countDocuments({ removed: false, status: 'shipped' }),
      Model.countDocuments({ removed: false, status: 'delivered' }),
      Model.countDocuments({ removed: false, status: 'cancelled' }),
      Model.countDocuments({ removed: false, status: 'invoiced' }),
    ]);

    return res.status(200).json({
      success: true,
      result: { total, draft, pending, confirmed, shipped, delivered, cancelled, invoiced },
      message: 'Sales Order summary',
    });
  };

  return methods;
}

module.exports = modelController();

export {};