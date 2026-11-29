const mongoose = require('mongoose');

const Model = mongoose.model('Invoice');
const ModelPayment = mongoose.model('Payment');
const stockService = require('@/services/stockService');

const resolveProductRef = (item: { product?: { _id: string } | string }) => {
  const ref = item.product;
  return typeof ref === 'object' && ref ? ref._id : ref;
};

import type { Request, Response } from 'express';
import type { AuthenticatedRequest } from '@/types/common';

const remove = async (req: Request, res: Response) => {
  const deletedInvoice = await Model.findOneAndUpdate(
    {
      _id: req.params.id,
      removed: false,
    },
    {
      $set: {
        removed: true,
      },
    }
  ).exec();

  if (!deletedInvoice) {
    return res.status(404).json({
      success: false,
      result: null,
      message: 'Invoice not found',
    });
  }

  // Reverse stock based on the invoice status at deletion time.
  // Draft invoices reserved stock (release it); confirmed invoices deducted stock (restore it).
  const items = deletedInvoice.items || [];
  for (const item of items) {
    const productRef = resolveProductRef(item);
    if (productRef && item.quantity) {
      try {
        if (deletedInvoice.status === 'draft') {
          await stockService.releaseStock({
            productId: productRef,
            quantity: item.quantity,
            reference: deletedInvoice._id.toString(),
            referenceModel: 'Invoice',
            notes: `Stock reservation released (invoice deleted) ${deletedInvoice.number || deletedInvoice._id}`,
            createdBy: (req as AuthenticatedRequest).admin?._id,
          });
        } else {
          await stockService.restoreStock({
            productId: productRef,
            quantity: item.quantity,
            reference: deletedInvoice._id.toString(),
            referenceModel: 'Invoice',
            notes: `Stock restored (invoice deleted) ${deletedInvoice.number || deletedInvoice._id}`,
            createdBy: (req as AuthenticatedRequest).admin?._id,
          });
        }
      } catch (error: unknown) {
        const err = error as { message?: string };
        // Stock reversal failures should not block invoice deletion; record and continue.
        console.error('Stock reversal failed on invoice delete:', err?.message);
      }
    }
  }

  const paymentsInvoices = await ModelPayment.updateMany(
    { invoice: deletedInvoice._id },
    { $set: { removed: true } }
  );
  return res.status(200).json({
    success: true,
    result: deletedInvoice,
    message: 'Invoice deleted successfully',
  });
};

module.exports = remove;

export {};
