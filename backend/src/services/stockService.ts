interface StockError extends Error {
  code?: string;
  available?: number;
}

interface StockOptions {
  productId: string;
  quantity: number;
  type?: 'in' | 'out' | 'adjustment';
  reference?: string;
  referenceModel?: string;
  notes?: string;
  createdBy?: string;
  session: any;
  unitCost?: number;
}

const mongoose = require('mongoose');

const ProductModel = mongoose.model('Product');
const InventoryStockModel = mongoose.model('InventoryStock');

/**
 * Centralized stock service.
 *
 * Every mutation that affects product stock or creates an InventoryStock movement
 * goes through here so that:
 *   * Product.stockQuantity and Product.reservedQuantity stay in sync with
 *     InventoryStock movements (single source of truth).
 *   * Check-and-decrement is atomic (compatible with standalone MongoDB, no
 *     replica-set transactions required) — prevents overselling under concurrency.
 *   * Manual inventory adjustments actually update the product's on-hand stock.
 *
 * Stock model:
 *   stockQuantity      = physical on-hand quantity
 *   reservedQuantity   = quantity committed to draft/pending orders
 *   availableQuantity  = stockQuantity - reservedQuantity (what can be sold)
 */

const stockService = {
  // ------------------------------------------------------------------
  // Atomic stock deduction (stockQuantity). Used for confirmed sales.
  // ------------------------------------------------------------------
  async deductStock({
    productId,
    quantity,
    reference,
    referenceModel,
    notes,
    createdBy,
    session = null,
  }: StockOptions) {
    if (!quantity || quantity <= 0) {
      const err: StockError = new Error('Quantity must be greater than zero');
      err.code = 'INVALID_QUANTITY';
      throw err;
    }

    // Atomic check-and-decrement: only decrement if enough *available* stock
    // (stockQuantity - reservedQuantity) is on hand. The $expr makes the
    // check and the $inc a single atomic operation on standalone MongoDB.
    const updated = await ProductModel.findOneAndUpdate(
      {
        _id: productId,
        removed: false,
        trackStock: true,
        $expr: {
          $gte: [
            { $subtract: ['$stockQuantity', { $ifNull: ['$reservedQuantity', 0] }] },
            quantity,
          ],
        },
      },
      { $inc: { stockQuantity: -quantity }, updated: new Date() },
      { new: true, session },
    ).exec();

    if (updated) {
      await new InventoryStockModel({
        product: productId,
        type: 'out',
        quantity,
        reference,
        referenceModel,
        notes: notes || 'Stock out',
        createdBy,
        created: new Date(),
        updated: new Date(),
      }).save({ session });
      return { product: updated, reserved: false };
    }

    // Update didn't match: product missing, stock not tracked, or insufficient stock.
    const product = await ProductModel.findOne({ _id: productId, removed: false })
      .session(session)
    .exec();
    if (!product) {
      const err: StockError = new Error('Product not found');
      err.code = 'PRODUCT_NOT_FOUND';
      throw err;
    }
    if (!product.trackStock) {
      return { product, reserved: false }; // stock not tracked, nothing to do
    }

    const available =
      (product.stockQuantity || 0) - (product.reservedQuantity || 0);
    if (!product.allowBackorder) {
      const err: StockError = new Error(
        `Insufficient stock for "${product.name}". Available: ${available}, Requested: ${quantity}`
      );
      err.code = 'INSUFFICIENT_STOCK';
      err.available = available;
      throw err;
    }

    // Backorder allowed: allow stock to go negative.
    const updatedBackorder = await ProductModel.findOneAndUpdate(
      { _id: productId, removed: false },
      { $inc: { stockQuantity: -quantity }, updated: new Date() },
      { new: true, session },
    ).exec();
    await new InventoryStockModel({
      product: productId,
      type: 'out',
      quantity,
      reference,
      referenceModel,
      notes: notes || 'Stock out (backorder)',
      createdBy,
      created: new Date(),
      updated: new Date(),
    }).save({ session });
    return { product: updatedBackorder, reserved: false };
  },

  // ------------------------------------------------------------------
  // Restore stock (stockQuantity). Used when reversing a confirmed sale.
  // ------------------------------------------------------------------
  async restoreStock({
    productId,
    quantity,
    reference,
    referenceModel,
    notes,
    createdBy,
    session = null,
  }: StockOptions) {
    if (!quantity || quantity <= 0) {
      const err: StockError = new Error('Quantity must be greater than zero');
      err.code = 'INVALID_QUANTITY';
      throw err;
    }

    const product = await ProductModel.findOne({ _id: productId, removed: false })
      .session(session)
    .exec();
    if (!product) {
      const err: StockError = new Error('Product not found');
      err.code = 'PRODUCT_NOT_FOUND';
      throw err;
    }
    if (!product.trackStock) {
      return { product, reserved: false };
    }

    await ProductModel.findOneAndUpdate(
      { _id: productId, removed: false },
      { $inc: { stockQuantity: quantity }, updated: new Date() },
      { new: true, session },
    ).exec();

    await new InventoryStockModel({
      product: productId,
      type: 'in',
      quantity,
      reference,
      referenceModel,
      notes: notes || 'Stock in',
      createdBy,
      created: new Date(),
      updated: new Date(),
    }).save({ session });

    return { product, reserved: false };
  },

  // ------------------------------------------------------------------
  // Reserve stock (reservedQuantity). Used for draft/pending orders: physical
  // stock is untouched but the quantity is committed and no longer available.
  // ------------------------------------------------------------------
  async reserveStock({
    productId,
    quantity,
    reference,
    referenceModel,
    notes,
    createdBy,
    session = null,
  }: StockOptions) {
    if (!quantity || quantity <= 0) {
      const err: StockError = new Error('Quantity must be greater than zero');
      err.code = 'INVALID_QUANTITY';
      throw err;
    }

    const product = await ProductModel.findOne({ _id: productId, removed: false })
      .session(session)
    .exec();
    if (!product) {
      const err: StockError = new Error('Product not found');
      err.code = 'PRODUCT_NOT_FOUND';
      throw err;
    }
    if (!product.trackStock) {
      return { product, reserved: false };
    }

    const available =
      (product.stockQuantity || 0) - (product.reservedQuantity || 0);
    if (available < quantity && !product.allowBackorder) {
      const err: StockError = new Error(
        `Insufficient available stock for "${product.name}". Available: ${available}, Requested: ${quantity}`
      );
      err.code = 'INSUFFICIENT_STOCK';
      err.available = available;
      throw err;
    }

    await ProductModel.findOneAndUpdate(
      { _id: productId, removed: false },
      { $inc: { reservedQuantity: quantity }, updated: new Date() },
      { new: true, session },
    ).exec();

    return { product, reserved: true };
  },

  // ------------------------------------------------------------------
  // Release a previously reserved quantity (reservedQuantity).
  // ------------------------------------------------------------------
  async releaseStock({
    productId,
    quantity,
    reference,
    referenceModel,
    notes,
    createdBy,
    session = null,
  }: StockOptions) {
    if (!quantity || quantity <= 0) {
      const err: StockError = new Error('Quantity must be greater than zero');
      err.code = 'INVALID_QUANTITY';
      throw err;
    }

    const product = await ProductModel.findOne({ _id: productId, removed: false })
      .session(session)
    .exec();
    if (!product) {
      const err: StockError = new Error('Product not found');
      err.code = 'PRODUCT_NOT_FOUND';
      throw err;
    }
    if (!product.trackStock) {
      return { product, reserved: false };
    }

    await ProductModel.findOneAndUpdate(
      { _id: productId, removed: false },
      {
        $inc: { reservedQuantity: -quantity },
        reservedQuantity: {
          $max: [0, { $subtract: ['$reservedQuantity', quantity] }],
        },
        updated: new Date(),
      },
      { new: true, session },
    ).exec();

    return { product, reserved: true };
  },

  // ------------------------------------------------------------------
  // Manual inventory adjustment that updates Product.stockQuantity.
  //   'in'     -> stockQuantity += quantity
  //   'out'    -> stockQuantity -= quantity (available-stock check)
  //   'adjustment' -> stockQuantity += quantity (signed delta)
  // ------------------------------------------------------------------
  async adjustStock({
    productId,
    type,
    quantity,
    reference,
    referenceModel,
    notes,
    createdBy,
    session = null,
    unitCost,
  }: StockOptions) {
    if (!quantity || quantity <= 0) {
      const err: StockError = new Error('Quantity must be greater than zero');
      err.code = 'INVALID_QUANTITY';
      throw err;
    }
    if (!type || !['in', 'out', 'adjustment'].includes(type)) {
      const err: StockError = new Error("Invalid stock movement type");
      err.code = 'INVALID_TYPE';
      throw err;
    }

    const product = await ProductModel.findOne({ _id: productId, removed: false })
      .session(session)
    .exec();
    if (!product) {
      const err: StockError = new Error('Product not found');
      err.code = 'PRODUCT_NOT_FOUND';
      throw err;
    }
    if (!product.trackStock) {
      return { product };
    }

    let inc = 0;
    if (type === 'in' || type === 'adjustment') {
      inc = quantity;
    } else if (type === 'out') {
      const available =
        (product.stockQuantity || 0) - (product.reservedQuantity || 0);
      if (available < quantity && !product.allowBackorder) {
        const err: StockError = new Error(
          `Insufficient available stock for "${product.name}". Available: ${available}, Requested: ${quantity}`
        );
        err.code = 'INSUFFICIENT_STOCK';
        err.available = available;
        throw err;
      }
      inc = -quantity;
    }

    await ProductModel.findOneAndUpdate(
      { _id: productId, removed: false },
      { $inc: { stockQuantity: inc }, updated: new Date() },
      { new: true, session },
    ).exec();

    const costTotal = unitCost != null ? calculateRound(unitCost * quantity) : null;
    await new InventoryStockModel({
      product: productId,
      type,
      quantity,
      reference,
      referenceModel,
      notes: notes || `Manual stock ${type}`,
      unitCost,
      costTotal,
      createdBy,
      created: new Date(),
      updated: new Date(),
    }).save({ session });

    return { product, type, quantity };
  },

  // ------------------------------------------------------------------
  // Convert a reservation into a physical deduction:
  //   reservedQuantity -= quantity  AND  stockQuantity -= quantity
  // Used when a draft/pending order is confirmed/shipped.
  // ------------------------------------------------------------------
  async confirmReservation({
    productId,
    quantity,
    reference,
    referenceModel,
    notes,
    createdBy,
    session = null,
  }: StockOptions) {
    if (!quantity || quantity <= 0) {
      const err: StockError = new Error('Quantity must be greater than zero');
      err.code = 'INVALID_QUANTITY';
      throw err;
    }

    const product = await ProductModel.findOne({ _id: productId, removed: false })
      .session(session)
    .exec();
    if (!product) {
      const err: StockError = new Error('Product not found');
      err.code = 'PRODUCT_NOT_FOUND';
      throw err;
    }
    if (!product.trackStock) {
      return { product, reserved: false };
    }

    if ((product.reservedQuantity || 0) < quantity) {
      const err: StockError = new Error(
        `Not enough reserved stock for "${product.name}". Reserved: ${product.reservedQuantity}, Requested: ${quantity}`
      );
      err.code = 'INSUFFICIENT_RESERVATION';
      throw err;
    }

    await ProductModel.findOneAndUpdate(
      { _id: productId, removed: false },
      {
        $inc: { reservedQuantity: -quantity, stockQuantity: -quantity },
        updated: new Date(),
      },
      { new: true, session },
    ).exec();

    await new InventoryStockModel({
      product: productId,
      type: 'out',
      quantity,
      reference,
      referenceModel,
      notes: notes || 'Stock out (reservation confirmed)',
      createdBy,
      created: new Date(),
      updated: new Date(),
    }).save({ session });

    return { product, reserved: false };
  },

  // ------------------------------------------------------------------
  // availableQuantity = stockQuantity - reservedQuantity
  // ------------------------------------------------------------------
  async getAvailableStock(productId: string, session: any = null) {
    const product = await ProductModel.findOne({ _id: productId, removed: false })
      .session(session)
    .lean()
    .exec();
    if (!product) return null;
    return (product.stockQuantity || 0) - (product.reservedQuantity || 0);
  },
};

function calculateRound(value: number) {
  const factor = 100;
  return Math.round((value + Number.EPSILON) * factor) / factor;
}

module.exports = stockService;

export {};
