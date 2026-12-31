const mongoose = require('mongoose');
const createCRUDController = require('@/controllers/middlewaresControllers/createCRUDController');
const { buildSearchRegExp } = require('@/utils/queryParams');
const { calculate } = require('@/helpers');
const { increaseBySettingKey } = require('@/middlewares/settings');

const ProductModel = mongoose.model('Product');
const ProductCategoryModel = mongoose.model('ProductCategory');
const InventoryStockModel = mongoose.model('InventoryStock');
const ClientModel = mongoose.model('Client');
const InvoiceModel = mongoose.model('Invoice');
const PaymentModel = mongoose.model('Payment');
const POSOrderModel = mongoose.model('POSOrder');
const POSTableModel = mongoose.model('POSTable');
const POSShiftModel = mongoose.model('POSShift');
const POSLoyaltyModel = mongoose.model('POSLoyalty');

import type { Request, Response } from 'express';
import type { AuthenticatedRequest } from '@/types/common';

const round2 = (value: number): number => Math.round((Number(value) + Number.EPSILON) * 100) / 100;

type MenuItemInput = {
  productId?: string;
  product?: string;
  quantity?: number;
  price?: number;
  modifiers?: { group?: string; option?: string; priceDelta?: number }[];
  note?: string;
  station?: string;
};

/**
 * Resolve a cart line against the trusted product record. Client supplied
 * prices are ignored for catalogue products; modifier deltas are taken from the
 * product definition so a tampered request cannot change the sale price.
 */
async function resolveOrderItems(items: MenuItemInput[]) {
  const resolved: any[] = [];
  for (const raw of items || []) {
    const productId = raw.productId || raw.product;
    if (!productId) continue;
    const product = await ProductModel.findOne({ _id: productId, removed: false }).exec();
    if (!product) {
      throw new Error(`Product not found: ${productId}`);
    }
    const quantity = Math.max(1, Number(raw.quantity) || 1);

    let unitPrice = Number(product.price) || 0;
    const modifiers: { group: string; option: string; priceDelta: number }[] = [];
    for (const incoming of raw.modifiers || []) {
      const group = (product.modifierGroups || []).find(
        (g: any) => String(g.name).toLowerCase() === String(incoming.group || '').toLowerCase()
      );
      if (!group) continue;
      const option = (group.options || []).find(
        (o: any) => String(o.name).toLowerCase() === String(incoming.option || '').toLowerCase()
      );
      if (!option) continue;
      unitPrice = calculate.add(unitPrice, Number(option.priceDelta) || 0);
      modifiers.push({
        group: group.name,
        option: option.name,
        priceDelta: Number(option.priceDelta) || 0,
      });
    }

    unitPrice = round2(unitPrice);
    const lineTotal = round2(calculate.multiply(unitPrice, quantity));

    resolved.push({
      product: product._id,
      itemName: product.name,
      quantity,
      basePrice: Number(product.price) || 0,
      price: unitPrice,
      total: lineTotal,
      modifiers,
      note: raw.note || '',
      station: raw.station || product.station || 'kitchen',
      prepStatus: 'queued',
    });
  }
  return resolved;
}

function summarizeItems(items: any[], pos: any, options: { taxRate?: number; serviceChargeRate?: number; discount?: number; tip?: number }) {
  const subTotal = round2(items.reduce((sum, item) => calculate.add(sum, item.total), 0));
  const taxRate = Number(options.taxRate ?? pos.config?.taxRate ?? 0);
  const serviceChargeRate = Number(options.serviceChargeRate ?? pos.config?.serviceChargeRate ?? 0);
  const taxTotal = round2(calculate.multiply(subTotal, taxRate / 100));
  const serviceCharge = round2(calculate.multiply(subTotal, serviceChargeRate / 100));
  const discount = Math.min(Number(options.discount) || 0, subTotal);
  const tip = Number(options.tip) || 0;
  let total = calculate.add(subTotal, taxTotal);
  total = calculate.add(total, serviceCharge);
  total = calculate.sub(total, discount);
  total = calculate.add(total, tip);
  total = Math.max(0, round2(total));

  return {
    subTotal,
    taxRate,
    taxTotal,
    serviceChargeRate,
    serviceCharge,
    discount: round2(discount),
    tip: round2(tip),
    total,
  };
}

async function nextNumber(settingKey: string, fallback: () => number) {
  const value = await increaseBySettingKey({ settingKey });
  const numeric = Number(value);
  if (Number.isFinite(numeric) && numeric > 0) return numeric;
  return fallback();
}

async function resolveClient({
  customer,
  customerName,
  customerPhone,
  adminId,
}: {
  customer?: string;
  customerName?: string;
  customerPhone?: string;
  adminId?: string;
}) {
  if (customer && mongoose.Types.ObjectId.isValid(customer)) {
    const existing = await ClientModel.findOne({ _id: customer, removed: false }).exec();
    if (existing) return existing;
  }
  if (customerPhone) {
    let byPhone = await ClientModel.findOne({ phone: customerPhone, removed: false }).exec();
    if (!byPhone) {
      byPhone = await new ClientModel({
        name: customerName || 'POS Customer',
        phone: customerPhone,
        createdBy: adminId,
      }).save();
    }
    return byPhone;
  }
  return null; // guest sale: no Client document is created
}

function sampleCatalog(type: string) {
  if (type === 'pizza') {
    return {
      categories: [
        { name: 'Pizzas', color: '#e74c3c', icon: '🍕', sortOrder: 1 },
        { name: 'Sides', color: '#f39c12', icon: '🍟', sortOrder: 2 },
        { name: 'Drinks', color: '#3498db', icon: '🥤', sortOrder: 3 },
        { name: 'Desserts', color: '#9b59b6', icon: '🍰', sortOrder: 4 },
      ],
      products: [
        { name: 'Margherita', sku: 'PIZ-001', description: 'Classic tomato, mozzarella, basil', categoryIndex: 0, price: 12.99, costPrice: 4.5, stockQuantity: 50, minStock: 10, unit: 'pcs', trackStock: true, station: 'kitchen', prepTime: 15 },
        { name: 'Pepperoni', sku: 'PIZ-002', description: 'Pepperoni, mozzarella, tomato sauce', categoryIndex: 0, price: 14.99, costPrice: 5.0, stockQuantity: 50, minStock: 10, unit: 'pcs', trackStock: true, station: 'kitchen', prepTime: 15 },
        { name: 'BBQ Chicken', sku: 'PIZ-003', description: 'BBQ sauce, chicken, red onions, cilantro', categoryIndex: 0, price: 16.99, costPrice: 6.0, stockQuantity: 30, minStock: 8, unit: 'pcs', trackStock: true, station: 'kitchen', prepTime: 18 },
        { name: 'Vegetarian', sku: 'PIZ-004', description: 'Bell peppers, mushrooms, olives, onions', categoryIndex: 0, price: 15.99, costPrice: 5.5, stockQuantity: 40, minStock: 10, unit: 'pcs', trackStock: true, station: 'kitchen', prepTime: 16 },
        { name: 'Meat Lovers', sku: 'PIZ-005', description: 'Pepperoni, sausage, bacon, ham', categoryIndex: 0, price: 17.99, costPrice: 6.5, stockQuantity: 30, minStock: 8, unit: 'pcs', trackStock: true, station: 'kitchen', prepTime: 18 },
        { name: 'Garlic Bread', sku: 'SID-001', description: 'Toasted bread with garlic butter', categoryIndex: 1, price: 4.99, costPrice: 1.5, stockQuantity: 100, minStock: 20, unit: 'pcs', trackStock: true, station: 'kitchen', prepTime: 8 },
        { name: 'Chicken Wings', sku: 'SID-002', description: '8pcs Buffalo or BBQ wings', categoryIndex: 1, price: 9.99, costPrice: 3.5, stockQuantity: 50, minStock: 15, unit: 'pcs', trackStock: true, station: 'kitchen', prepTime: 12 },
        { name: 'Caesar Salad', sku: 'SID-003', description: 'Romaine, croutons, parmesan, caesar dressing', categoryIndex: 1, price: 7.99, costPrice: 2.5, stockQuantity: 40, minStock: 10, unit: 'pcs', trackStock: true, station: 'kitchen', prepTime: 6 },
        { name: 'Coca Cola', sku: 'DRK-001', description: '330ml can', categoryIndex: 2, price: 2.49, costPrice: 0.8, stockQuantity: 200, minStock: 50, unit: 'pcs', trackStock: true, station: 'barista', prepTime: 1 },
        { name: 'Sprite', sku: 'DRK-002', description: '330ml can', categoryIndex: 2, price: 2.49, costPrice: 0.8, stockQuantity: 200, minStock: 50, unit: 'pcs', trackStock: true, station: 'barista', prepTime: 1 },
        { name: 'Bottled Water', sku: 'DRK-003', description: '500ml', categoryIndex: 2, price: 1.99, costPrice: 0.5, stockQuantity: 300, minStock: 50, unit: 'pcs', trackStock: true, station: 'barista', prepTime: 1 },
        { name: 'Chocolate Lava Cake', sku: 'DST-001', description: 'Warm chocolate cake with vanilla ice cream', categoryIndex: 3, price: 6.99, costPrice: 2.5, stockQuantity: 30, minStock: 8, unit: 'pcs', trackStock: true, station: 'kitchen', prepTime: 7 },
        { name: 'Tiramisu', sku: 'DST-002', description: 'Classic Italian dessert', categoryIndex: 3, price: 5.99, costPrice: 2.0, stockQuantity: 25, minStock: 8, unit: 'pcs', trackStock: true, station: 'kitchen', prepTime: 4 },
      ],
    };
  }
  return {
    categories: [
      { name: 'Hot Coffee', color: '#8B4513', icon: '☕', sortOrder: 1 },
      { name: 'Cold Coffee', color: '#3498db', icon: '🧊', sortOrder: 2 },
      { name: 'Tea', color: '#27ae60', icon: '🍵', sortOrder: 3 },
      { name: 'Pastries', color: '#f39c12', icon: '🥐', sortOrder: 4 },
      { name: 'Add-ons', color: '#9b59b6', icon: '🥛', sortOrder: 5 },
    ],
    products: [
      { name: 'Espresso', sku: 'COF-001', description: 'Single shot of rich espresso', categoryIndex: 0, price: 2.5, costPrice: 0.3, stockQuantity: 1000, minStock: 200, unit: 'pcs', trackStock: false, station: 'barista', prepTime: 2 },
      { name: 'Double Espresso', sku: 'COF-002', description: 'Double shot of rich espresso', categoryIndex: 0, price: 3.5, costPrice: 0.5, stockQuantity: 1000, minStock: 200, unit: 'pcs', trackStock: false, station: 'barista', prepTime: 2 },
      { name: 'Americano', sku: 'COF-003', description: 'Espresso with hot water', categoryIndex: 0, price: 3.0, costPrice: 0.3, stockQuantity: 1000, minStock: 200, unit: 'pcs', trackStock: false, station: 'barista', prepTime: 3 },
      { name: 'Cappuccino', sku: 'COF-004', description: 'Espresso, steamed milk, foam', categoryIndex: 0, price: 4.5, costPrice: 0.8, stockQuantity: 1000, minStock: 200, unit: 'pcs', trackStock: false, station: 'barista', prepTime: 3 },
      { name: 'Latte', sku: 'COF-005', description: 'Espresso with steamed milk', categoryIndex: 0, price: 4.5, costPrice: 0.8, stockQuantity: 1000, minStock: 200, unit: 'pcs', trackStock: false, station: 'barista', prepTime: 3 },
      { name: 'Flat White', sku: 'COF-006', description: 'Espresso with microfoam milk', categoryIndex: 0, price: 4.75, costPrice: 0.8, stockQuantity: 1000, minStock: 200, unit: 'pcs', trackStock: false, station: 'barista', prepTime: 3 },
      { name: 'Mocha', sku: 'COF-007', description: 'Espresso, chocolate, steamed milk', categoryIndex: 0, price: 5.0, costPrice: 1.0, stockQuantity: 1000, minStock: 200, unit: 'pcs', trackStock: false, station: 'barista', prepTime: 4 },
      { name: 'Iced Americano', sku: 'COF-008', description: 'Espresso over ice with water', categoryIndex: 1, price: 3.5, costPrice: 0.3, stockQuantity: 1000, minStock: 200, unit: 'pcs', trackStock: false, station: 'barista', prepTime: 3 },
      { name: 'Iced Latte', sku: 'COF-009', description: 'Espresso over ice with milk', categoryIndex: 1, price: 4.75, costPrice: 0.8, stockQuantity: 1000, minStock: 200, unit: 'pcs', trackStock: false, station: 'barista', prepTime: 3 },
      { name: 'Cold Brew', sku: 'COF-010', description: 'Steeped 18 hours, smooth & strong', categoryIndex: 1, price: 4.5, costPrice: 0.6, stockQuantity: 500, minStock: 100, unit: 'pcs', trackStock: true, station: 'barista', prepTime: 2 },
      { name: 'Frappuccino', sku: 'COF-011', description: 'Blended coffee with ice cream', categoryIndex: 1, price: 5.5, costPrice: 1.2, stockQuantity: 200, minStock: 50, unit: 'pcs', trackStock: true, station: 'barista', prepTime: 4 },
      { name: 'Earl Grey', sku: 'TEA-001', description: 'Classic bergamot black tea', categoryIndex: 2, price: 3.0, costPrice: 0.25, stockQuantity: 500, minStock: 100, unit: 'pcs', trackStock: true, station: 'barista', prepTime: 3 },
      { name: 'Green Tea', sku: 'TEA-002', description: 'Premium Japanese green tea', categoryIndex: 2, price: 3.0, costPrice: 0.25, stockQuantity: 500, minStock: 100, unit: 'pcs', trackStock: true, station: 'barista', prepTime: 3 },
      { name: 'Chai Latte', sku: 'TEA-003', description: 'Spiced tea with steamed milk', categoryIndex: 2, price: 4.5, costPrice: 0.7, stockQuantity: 500, minStock: 100, unit: 'pcs', trackStock: false, station: 'barista', prepTime: 3 },
      { name: 'Croissant', sku: 'PAS-001', description: 'Buttery, flaky French croissant', categoryIndex: 3, price: 3.5, costPrice: 1.0, stockQuantity: 50, minStock: 10, unit: 'pcs', trackStock: true, station: 'kitchen', prepTime: 1 },
      { name: 'Chocolate Croissant', sku: 'PAS-002', description: 'Croissant filled with chocolate', categoryIndex: 3, price: 4.0, costPrice: 1.2, stockQuantity: 40, minStock: 10, unit: 'pcs', trackStock: true, station: 'kitchen', prepTime: 1 },
      { name: 'Cinnamon Roll', sku: 'PAS-003', description: 'Warm cinnamon roll with icing', categoryIndex: 3, price: 4.5, costPrice: 1.3, stockQuantity: 30, minStock: 8, unit: 'pcs', trackStock: true, station: 'kitchen', prepTime: 1 },
      { name: 'Blueberry Muffin', sku: 'PAS-004', description: 'Fresh blueberry muffin', categoryIndex: 3, price: 3.75, costPrice: 1.1, stockQuantity: 40, minStock: 10, unit: 'pcs', trackStock: true, station: 'kitchen', prepTime: 1 },
      { name: 'Extra Shot', sku: 'ADD-001', description: 'Additional espresso shot', categoryIndex: 4, price: 0.75, costPrice: 0.15, stockQuantity: 1000, minStock: 200, unit: 'pcs', trackStock: false, station: 'barista', prepTime: 1 },
      { name: 'Syrup (Vanilla/Caramel/Hazelnut)', sku: 'ADD-002', description: 'Flavored syrup pump', categoryIndex: 4, price: 0.5, costPrice: 0.1, stockQuantity: 1000, minStock: 200, unit: 'pcs', trackStock: false, station: 'barista', prepTime: 1 },
      { name: 'Oat Milk', sku: 'ADD-003', description: 'Oat milk alternative', categoryIndex: 4, price: 0.75, costPrice: 0.2, stockQuantity: 200, minStock: 50, unit: 'pcs', trackStock: true, station: 'barista', prepTime: 1 },
      { name: 'Almond Milk', sku: 'ADD-004', description: 'Almond milk alternative', categoryIndex: 4, price: 0.75, costPrice: 0.2, stockQuantity: 200, minStock: 50, unit: 'pcs', trackStock: true, station: 'barista', prepTime: 1 },
    ],
  };
}

function modifierGroupsFor(type: string, categoryName: string) {
  const isDrink = /coffee|tea|drink/i.test(categoryName);
  const isPizza = /pizza/i.test(categoryName);
  if (type === 'pizza' && isPizza) {
    return [
      {
        name: 'Size',
        required: true,
        multiple: false,
        min: 1,
        max: 1,
        options: [
          { name: 'Small', priceDelta: -2, isDefault: false },
          { name: 'Medium', priceDelta: 0, isDefault: true },
          { name: 'Large', priceDelta: 3, isDefault: false },
        ],
      },
      {
        name: 'Crust',
        required: true,
        multiple: false,
        min: 1,
        max: 1,
        options: [
          { name: 'Thin', priceDelta: 0, isDefault: true },
          { name: 'Regular', priceDelta: 1, isDefault: false },
          { name: 'Stuffed', priceDelta: 2.5, isDefault: false },
          { name: 'Gluten-Free', priceDelta: 2, isDefault: false },
        ],
      },
      {
        name: 'Toppings',
        required: false,
        multiple: true,
        min: 0,
        max: 5,
        options: [
          { name: 'Extra Cheese', priceDelta: 1.5 },
          { name: 'Pepperoni', priceDelta: 2 },
          { name: 'Mushrooms', priceDelta: 1 },
          { name: 'Olives', priceDelta: 1 },
          { name: 'Bacon', priceDelta: 2.5 },
        ],
      },
    ];
  }
  if (isDrink) {
    return [
      {
        name: 'Size',
        required: true,
        multiple: false,
        min: 1,
        max: 1,
        options: [
          { name: 'Small', priceDelta: -0.5 },
          { name: 'Medium', priceDelta: 0, isDefault: true },
          { name: 'Large', priceDelta: 0.75 },
        ],
      },
      {
        name: 'Temperature',
        required: true,
        multiple: false,
        min: 1,
        max: 1,
        options: [
          { name: 'Hot', priceDelta: 0, isDefault: true },
          { name: 'Iced', priceDelta: 0.25 },
        ],
      },
      {
        name: 'Milk',
        required: false,
        multiple: false,
        min: 0,
        max: 1,
        options: [
          { name: 'Whole', priceDelta: 0, isDefault: true },
          { name: 'Oat', priceDelta: 0.75 },
          { name: 'Almond', priceDelta: 0.75 },
          { name: 'Soy', priceDelta: 0.5 },
        ],
      },
      {
        name: 'Extras',
        required: false,
        multiple: true,
        min: 0,
        max: 4,
        options: [
          { name: 'Extra Shot', priceDelta: 0.75 },
          { name: 'Vanilla Syrup', priceDelta: 0.5 },
          { name: 'Caramel Syrup', priceDelta: 0.5 },
          { name: 'Whipped Cream', priceDelta: 0.5 },
        ],
      },
    ];
  }
  return [];
}

function modelController() {
  const Model = mongoose.model('POS');
  const methods = createCRUDController('POS');

  methods.create = async (req: Request, res: Response) => {
    const existing = await Model.findOne({ removed: false }).exec();
    if (existing) {
      return res.status(409).json({ success: false, result: existing, message: 'Only one POS is allowed. Edit the existing one.' });
    }
    const adminId = (req as AuthenticatedRequest).admin?._id;
    const result = await new Model({ ...req.body, removed: false, createdBy: adminId }).save();
    return res.status(200).json({ success: true, result, message: 'POS created successfully' });
  };

  // ------------------------------------------------------------------
  // Sample data
  // ------------------------------------------------------------------
  methods.initializeSample = async (req: Request, res: Response) => {
    const { type = 'coffee_shop' } = req.body || {};
    const posId =
      (req.params && (req.params as any).id) ||
      (req.body && req.body.posId) ||
      (await Model.findOne({ removed: false }).select('_id').exec())?._id;
    const adminId = (req as AuthenticatedRequest).admin?._id;

    try {
      const catalog = sampleCatalog(type);

      let pos: any;
      if (posId) {
        pos = await Model.findOne({ _id: posId, removed: false }).exec();
        if (!pos) {
          return res.status(404).json({ success: false, result: null, message: 'POS not found' });
        }
        pos.name = pos.name || (type === 'pizza' ? 'Pizza Palace POS' : 'Coffee Corner POS');
        pos.type = type;
        pos.config = {
          ...(pos.config?.toObject ? pos.config.toObject() : pos.config),
          currency: 'USD',
          taxRate: 8.5,
          serviceChargeRate: 0,
          receiptFooter: type === 'pizza' ? 'Thank you for choosing Pizza Palace!' : 'Thank you for visiting Coffee Corner!',
          enableTips: true,
          tipPercentages: [10, 15, 20],
          requireCustomer: false,
          printReceipt: true,
        };
        pos.categories = catalog.categories;
        await pos.save();
      } else {
        pos = await new Model({
          name: type === 'pizza' ? 'Pizza Palace POS' : 'Coffee Corner POS',
          type,
          config: {
            currency: 'USD',
            taxRate: 8.5,
            serviceChargeRate: 0,
            receiptFooter: type === 'pizza' ? 'Thank you for choosing Pizza Palace!' : 'Thank you for visiting Coffee Corner!',
            enableTips: true,
            tipPercentages: [10, 15, 20],
            requireCustomer: false,
            printReceipt: true,
          },
          categories: catalog.categories,
          createdBy: adminId,
        }).save();
      }

      // Categories (reuse existing by name when re-initializing).
      const categories: any[] = [];
      for (const cat of catalog.categories) {
        let category = await ProductCategoryModel.findOne({ name: cat.name, removed: false }).exec();
        if (!category) {
          category = await new ProductCategoryModel({ name: cat.name, enabled: true, createdBy: adminId }).save();
        }
        categories.push(category);
      }

      const products: any[] = [];
      for (const p of catalog.products as any[]) {
        const category = categories[p.categoryIndex];
        let product = await ProductModel.findOne({ sku: p.sku, removed: false }).exec();
        const payload = {
          name: p.name,
          sku: p.sku,
          description: p.description,
          category: category?._id,
          price: p.price,
          costPrice: p.costPrice,
          stockQuantity: p.stockQuantity,
          minStock: p.minStock,
          unit: p.unit,
          taxRate: 8.5,
          trackStock: p.trackStock,
          station: p.station,
          prepTime: p.prepTime,
          modifierGroups: modifierGroupsFor(type, category?.name || ''),
          createdBy: adminId,
        };
        if (product) {
          Object.assign(product, payload);
          await product.save();
        } else {
          product = await new ProductModel(payload).save();
        }
        products.push(product);
      }

      // Seed a small floor plan (idempotent by number).
      const existingTables = await POSTableModel.countDocuments({ posId: pos._id, removed: false });
      if (existingTables === 0) {
        const tablePayloads = Array.from({ length: 8 }).map((_, index) => ({
          posId: pos._id,
          name: `Table ${index + 1}`,
          number: String(index + 1),
          seats: index < 4 ? 2 : 4,
          section: index < 4 ? 'Main Floor' : 'Window',
          shape: index % 2 === 0 ? 'square' : 'round',
          x: (index % 4) * 140,
          y: Math.floor(index / 4) * 140,
          createdBy: adminId,
        }));
        await POSTableModel.insertMany(tablePayloads);
      }

      return res.status(200).json({
        success: true,
        result: { pos, categories, products: products.length },
        message: `${type === 'pizza' ? 'Pizza Palace' : 'Coffee Corner'} POS initialized with sample data`,
      });
    } catch (error: unknown) {
      const err = error as { message?: string };
      return res.status(500).json({
        success: false,
        result: null,
        message: err?.message || 'Failed to initialize POS sample data',
      });
    }
  };

  // ------------------------------------------------------------------
  // Menu (categories + products + modifiers + tables + shift)
  // ------------------------------------------------------------------
  methods.getMenu = async (req: Request, res: Response) => {
    const { id } = req.params;
    const pos = await Model.findOne({ _id: id, removed: false }).exec();
    if (!pos) {
      return res.status(404).json({ success: false, result: null, message: 'POS not found' });
    }

    const categories = await ProductCategoryModel.find({ removed: false, enabled: true }).sort({ created: 1 }).exec();
    const products = await ProductModel.find({ removed: false, enabled: true }).populate('category', 'name').exec();

    const menu = categories
      .map((cat: any) => ({
        _id: cat._id,
        name: cat.name,
        color: pos.categories?.find((c: any) => c.name === cat.name)?.color || '#52008c',
        icon: pos.categories?.find((c: any) => c.name === cat.name)?.icon || '📦',
        products: products
          .filter((p: any) => p.category?._id?.toString() === cat._id.toString())
          .map((p: any) => ({
            _id: p._id,
            name: p.name,
            description: p.description,
            price: p.price,
            sku: p.sku,
            image: p.image || '',
            station: p.station || 'kitchen',
            prepTime: p.prepTime || 0,
            trackStock: p.trackStock,
            stockQuantity: p.stockQuantity,
            availableQuantity:
              typeof p.availableQuantity === 'number'
                ? p.availableQuantity
                : (p.stockQuantity || 0) - (p.reservedQuantity || 0),
            minStock: p.minStock,
            allowBackorder: p.allowBackorder,
            modifierGroups: p.modifierGroups || [],
          })),
      }))
      .filter((c: any) => c.products.length > 0);

    const tables = await POSTableModel.find({ posId: id, removed: false }).sort({ number: 1 }).exec();
    const openShift = await POSShiftModel.findOne({ posId: id, status: 'open', removed: false }).exec();

    return res.status(200).json({
      success: true,
      result: { pos, menu, tables, openShift },
      message: 'POS menu retrieved',
    });
  };

  // ------------------------------------------------------------------
  // Orders: create / hold / list / read / status / cancel / resume
  // ------------------------------------------------------------------
  const buildAndSaveOrder = async (req: Request, status: string) => {
    const { id } = req.params;
    const body = req.body || {};
    const adminId = (req as AuthenticatedRequest).admin?._id;

    const pos = await Model.findOne({ _id: id, removed: false }).exec();
    if (!pos) {
      const error: any = new Error('POS not found');
      error.status = 404;
      throw error;
    }

    const items = await resolveOrderItems(body.items || []);
    if (items.length === 0) {
      const error: any = new Error('No items in order');
      error.status = 400;
      throw error;
    }

    const totals = summarizeItems(items, pos, {
      taxRate: body.taxRate,
      serviceChargeRate: body.serviceChargeRate,
      discount: body.discount,
      tip: body.tip,
    });

    const orderNumber = await nextNumber('last_pos_order_number', () =>
      Math.floor(Date.now() / 1000) % 100000
    );

    const openShift = await POSShiftModel.findOne({ posId: id, status: 'open', removed: false }).exec();

    const order = await new POSOrderModel({
      posId: id,
      orderNumber,
      orderType: body.orderType || 'dine_in',
      table: body.tableId || undefined,
      customer: {
        _id: body.customer && mongoose.Types.ObjectId.isValid(body.customer) ? body.customer : undefined,
        name: body.customerName || '',
        phone: body.customerPhone || '',
      },
      items,
      ...totals,
      currency: pos.config?.currency || 'USD',
      status,
      kitchenStatus: status === 'preparing' ? 'in_progress' : 'pending',
      shift: openShift?._id,
      notes: body.notes || '',
      createdBy: adminId,
    }).save();

    if (body.tableId) {
      await POSTableModel.findOneAndUpdate(
        { _id: body.tableId },
        { status: 'occupied', currentOrder: order._id, updated: new Date() },
        { new: true }
      ).exec();
    }

    return order;
  };

  methods.holdOrder = async (req: Request, res: Response) => {
    try {
      const order = await buildAndSaveOrder(req, 'held');
      return res.status(200).json({ success: true, result: order, message: 'Order held successfully' });
    } catch (error: unknown) {
      const err = error as { message?: string; status?: number };
      return res.status(err?.status || 500).json({ success: false, result: null, message: err?.message || 'Failed to hold order' });
    }
  };

  methods.createKitchenOrder = async (req: Request, res: Response) => {
    try {
      const order = await buildAndSaveOrder(req, 'preparing');
      return res.status(200).json({ success: true, result: order, message: 'Order sent to kitchen' });
    } catch (error: unknown) {
      const err = error as { message?: string; status?: number };
      return res.status(err?.status || 500).json({ success: false, result: null, message: err?.message || 'Failed to create order' });
    }
  };

  methods.listOrders = async (req: Request, res: Response) => {
    const { id } = req.params;
    const { status, orderType, table, q, from, to, limit = 50 } = req.query as Record<string, string>;

    const query: Record<string, any> = { posId: id, removed: false };
    if (status && status !== 'all') {
      const statuses = String(status).split(',');
      query.status = { $in: statuses };
    }
    if (orderType && orderType !== 'all') query.orderType = orderType;
    if (table) query.table = table;
    if (q) {
      const regex = { $regex: buildSearchRegExp(q) };
      query.$or = [
        { 'customer.name': regex },
        { 'customer.phone': regex },
        { notes: regex },
      ];
    }
    if (from || to) {
      query.created = {};
      if (from) query.created.$gte = new Date(from);
      if (to) query.created.$lte = new Date(to);
    }

    const orders = await POSOrderModel.find(query)
      .sort({ created: -1 })
      .limit(Math.min(Number(limit) || 50, 200))
      .exec();

    return res.status(200).json({ success: true, result: orders, message: 'Orders retrieved' });
  };

  methods.readOrder = async (req: Request, res: Response) => {
    const { orderId } = req.params;
    const order = await POSOrderModel.findOne({ _id: orderId, removed: false }).exec();
    if (!order) {
      return res.status(404).json({ success: false, result: null, message: 'Order not found' });
    }
    return res.status(200).json({ success: true, result: order, message: 'Order retrieved' });
  };

  methods.updateOrderStatus = async (req: Request, res: Response) => {
    const { orderId } = req.params;
    const { status, kitchenStatus } = req.body || {};

    const update: Record<string, any> = { updated: new Date() };
    if (status) update.status = status;
    if (kitchenStatus) update.kitchenStatus = kitchenStatus;

    if (status === 'preparing') update.kitchenStatus = 'in_progress';
    if (status === 'ready') update.kitchenStatus = 'ready';
    if (status === 'served' || status === 'completed') update.kitchenStatus = 'served';

    const order = await POSOrderModel.findOneAndUpdate(
      { _id: orderId, removed: false },
      update,
      { new: true }
    ).exec();

    if (!order) {
      return res.status(404).json({ success: false, result: null, message: 'Order not found' });
    }

    if (status === 'completed' || status === 'served') {
      if (order.table) {
        await POSTableModel.findOneAndUpdate({ _id: order.table }, { status: 'cleaning', currentOrder: undefined }).exec();
      }
    }

    return res.status(200).json({ success: true, result: order, message: 'Order updated' });
  };

  methods.updateOrderItemStatus = async (req: Request, res: Response) => {
    const { orderId, itemId } = req.params;
    const { prepStatus } = req.body || {};
    if (!['queued', 'preparing', 'ready', 'served'].includes(prepStatus)) {
      return res.status(400).json({ success: false, result: null, message: 'Invalid prep status' });
    }

    const order = await POSOrderModel.findOne({ _id: orderId, removed: false }).exec();
    if (!order) {
      return res.status(404).json({ success: false, result: null, message: 'Order not found' });
    }

    const item = (order.items as any).id(itemId);
    if (!item) {
      return res.status(404).json({ success: false, result: null, message: 'Order item not found' });
    }
    item.prepStatus = prepStatus;

    const statuses = (order.items as any[]).map((i: any) => i.prepStatus);
    if (statuses.every((s: string) => s === 'served')) order.kitchenStatus = 'served';
    else if (statuses.every((s: string) => s === 'ready' || s === 'served')) order.kitchenStatus = 'ready';
    else if (statuses.some((s: string) => s === 'preparing' || s === 'ready' || s === 'served')) order.kitchenStatus = 'in_progress';
    order.updated = new Date();
    await order.save();

    return res.status(200).json({ success: true, result: order, message: 'Item updated' });
  };

  methods.cancelOrder = async (req: Request, res: Response) => {
    const { orderId } = req.params;
    const order = await POSOrderModel.findOneAndUpdate(
      { _id: orderId, removed: false },
      { status: 'cancelled', updated: new Date() },
      { new: true }
    ).exec();

    if (!order) {
      return res.status(404).json({ success: false, result: null, message: 'Order not found' });
    }
    if (order.table) {
      await POSTableModel.findOneAndUpdate(
        { _id: order.table },
        { status: 'available', currentOrder: undefined }
      ).exec();
    }

    return res.status(200).json({ success: true, result: order, message: 'Order cancelled' });
  };

  // ------------------------------------------------------------------
  // Tables
  // ------------------------------------------------------------------
  methods.listTables = async (req: Request, res: Response) => {
    const { id } = req.params;
    const tables = await POSTableModel.find({ posId: id, removed: false }).sort({ number: 1 }).exec();
    return res.status(200).json({ success: true, result: tables, message: 'Tables retrieved' });
  };

  methods.createTable = async (req: Request, res: Response) => {
    const { id } = req.params;
    const adminId = (req as AuthenticatedRequest).admin?._id;
    const { name, number, seats, section, shape } = req.body || {};
    if (!name) {
      return res.status(400).json({ success: false, result: null, message: 'Table name is required' });
    }
    const table = await new POSTableModel({
      posId: id,
      name,
      number,
      seats: seats || 2,
      section: section || 'Main Floor',
      shape: shape || 'square',
      createdBy: adminId,
    }).save();
    return res.status(200).json({ success: true, result: table, message: 'Table created' });
  };

  methods.updateTable = async (req: Request, res: Response) => {
    const { tableId } = req.params;
    const allowed = ['name', 'number', 'seats', 'section', 'status', 'shape', 'x', 'y', 'currentOrder', 'enabled'];
    const update: Record<string, any> = { updated: new Date() };
    for (const key of allowed) {
      if (req.body && req.body[key] !== undefined) update[key] = req.body[key];
    }
    if (update.status === 'available') update.currentOrder = undefined;
    const table = await POSTableModel.findOneAndUpdate({ _id: tableId, removed: false }, update, { new: true }).exec();
    if (!table) {
      return res.status(404).json({ success: false, result: null, message: 'Table not found' });
    }
    return res.status(200).json({ success: true, result: table, message: 'Table updated' });
  };

  methods.deleteTable = async (req: Request, res: Response) => {
    const { tableId } = req.params;
    const table = await POSTableModel.findOneAndUpdate(
      { _id: tableId, removed: false },
      { removed: true, updated: new Date() },
      { new: true }
    ).exec();
    if (!table) {
      return res.status(404).json({ success: false, result: null, message: 'Table not found' });
    }
    return res.status(200).json({ success: true, result: table, message: 'Table removed' });
  };

  // ------------------------------------------------------------------
  // Kitchen display
  // ------------------------------------------------------------------
  methods.getKdsOrders = async (req: Request, res: Response) => {
    const { id } = req.params;
    const { station } = req.query as Record<string, string>;
    const orders = await POSOrderModel.find({
      posId: id,
      removed: false,
      status: { $in: ['preparing', 'ready', 'open', 'served'] },
      kitchenStatus: { $in: ['pending', 'in_progress', 'ready'] },
    })
      .sort({ created: 1 })
      .limit(100)
      .exec();

    const filtered = station && station !== 'all'
      ? orders
          .map((order: any) => {
            const plain = order.toObject();
            plain.items = (plain.items || []).filter((item: any) => item.station === station);
            return plain;
          })
          .filter((order: any) => order.items.length > 0)
      : orders;

    return res.status(200).json({ success: true, result: filtered, message: 'Kitchen orders retrieved' });
  };

  // ------------------------------------------------------------------
  // Shift / cash drawer
  // ------------------------------------------------------------------
  methods.listShifts = async (req: Request, res: Response) => {
    const { id } = req.params;
    const shifts = await POSShiftModel.find({ posId: id, removed: false }).sort({ openedAt: -1 }).limit(50).exec();
    return res.status(200).json({ success: true, result: shifts, message: 'Shifts retrieved' });
  };

  methods.openShift = async (req: Request, res: Response) => {
    const { id } = req.params;
    const adminId = (req as AuthenticatedRequest).admin?._id;
    const { openingFloat = 0, notes = '' } = req.body || {};

    const existing = await POSShiftModel.findOne({ posId: id, status: 'open', removed: false }).exec();
    if (existing) {
      return res.status(200).json({ success: true, result: existing, message: 'A shift is already open' });
    }

    const shift = await new POSShiftModel({
      posId: id,
      status: 'open',
      openedBy: adminId,
      openedAt: new Date(),
      openingFloat: Number(openingFloat) || 0,
      expectedCash: Number(openingFloat) || 0,
      notes,
      createdBy: adminId,
    }).save();

    return res.status(200).json({ success: true, result: shift, message: 'Shift opened' });
  };

  methods.closeShift = async (req: Request, res: Response) => {
    const { shiftId } = req.params;
    const adminId = (req as AuthenticatedRequest).admin?._id;
    const { closingCash = 0, notes } = req.body || {};

    const shift = await POSShiftModel.findOne({ _id: shiftId, removed: false, status: 'open' }).exec();
    if (!shift) {
      return res.status(404).json({ success: false, result: null, message: 'Open shift not found' });
    }

    const orders = await POSOrderModel.find({ shift: shift._id, removed: false, paymentStatus: 'paid', status: 'completed' }).exec();

    let cashSales = 0;
    let cardSales = 0;
    let mobileSales = 0;
    let otherSales = 0;
    let tips = 0;
    let discounts = 0;
    let totalSales = 0;

    for (const order of orders) {
      tips = calculate.add(tips, order.tip || 0);
      discounts = calculate.add(discounts, order.discount || 0);
      totalSales = calculate.add(totalSales, order.total || 0);
      for (const payment of order.payments || []) {
        const amount = Number(payment.amount) || 0;
        if (payment.method === 'cash') cashSales = calculate.add(cashSales, amount);
        else if (payment.method === 'card') cardSales = calculate.add(cardSales, amount);
        else if (payment.method === 'mobile') mobileSales = calculate.add(mobileSales, amount);
        else otherSales = calculate.add(otherSales, amount);
      }
    }

    const expectedCash = round2(calculate.add(shift.openingFloat || 0, cashSales));
    shift.status = 'closed';
    shift.closedBy = adminId;
    shift.closedAt = new Date();
    shift.closingCash = Number(closingCash) || 0;
    shift.expectedCash = expectedCash;
    shift.difference = round2(calculate.sub(Number(closingCash) || 0, expectedCash));
    shift.totalSales = round2(totalSales);
    shift.cashSales = round2(cashSales);
    shift.cardSales = round2(cardSales);
    shift.mobileSales = round2(mobileSales);
    shift.otherSales = round2(otherSales);
    shift.tips = round2(tips);
    shift.discounts = round2(discounts);
    shift.orders = orders.length;
    if (notes !== undefined) shift.notes = notes;
    shift.updated = new Date();
    await shift.save();

    return res.status(200).json({ success: true, result: shift, message: 'Shift closed' });
  };

  methods.getShiftReport = async (req: Request, res: Response) => {
    const { id } = req.params;
    const open = await POSShiftModel.findOne({ posId: id, status: 'open', removed: false }).exec();

    // Live figures for the current open shift (before closing).
    let live = {
      orders: 0,
      totalSales: 0,
      cashSales: 0,
      cardSales: 0,
      mobileSales: 0,
      tips: 0,
      discounts: 0,
    };
    if (open) {
      const orders = await POSOrderModel.find({ shift: open._id, removed: false, paymentStatus: 'paid', status: 'completed' }).exec();
      for (const order of orders) {
        live.orders += 1;
        live.totalSales = calculate.add(live.totalSales, order.total || 0);
        live.tips = calculate.add(live.tips, order.tip || 0);
        live.discounts = calculate.add(live.discounts, order.discount || 0);
        for (const payment of order.payments || []) {
          const amount = Number(payment.amount) || 0;
          if (payment.method === 'cash') live.cashSales = calculate.add(live.cashSales, amount);
          else if (payment.method === 'card') live.cardSales = calculate.add(live.cardSales, amount);
          else if (payment.method === 'mobile') live.mobileSales = calculate.add(live.mobileSales, amount);
        }
      }
    }

    return res.status(200).json({ success: true, result: { openShift: open, live }, message: 'Shift report' });
  };

  // ------------------------------------------------------------------
  // Customer / loyalty lookup
  // ------------------------------------------------------------------
  methods.lookupCustomer = async (req: Request, res: Response) => {
    const { id } = req.params;
    const { q } = req.query as Record<string, string>;
    if (!q) {
      return res.status(200).json({ success: true, result: { loyalty: null, client: null, recentOrders: [] }, message: 'No query' });
    }

    const regex = { $regex: buildSearchRegExp(q) };
    const loyalty = await POSLoyaltyModel.findOne({ posId: id, removed: false, $or: [{ phone: regex }, { name: regex }] }).exec();
    const client = await ClientModel.findOne({ removed: false, $or: [{ phone: regex }, { name: regex }, { email: regex }] }).exec();

    let recentOrders: any[] = [];
    if (loyalty?.phone || client?.phone) {
      const phone = loyalty?.phone || client?.phone;
      recentOrders = await POSOrderModel.find({ posId: id, removed: false, 'customer.phone': phone, status: 'completed' })
        .sort({ created: -1 })
        .limit(5)
        .exec();
    }

    return res.status(200).json({ success: true, result: { loyalty, client, recentOrders }, message: 'Customer lookup' });
  };

  // ------------------------------------------------------------------
  // Settlement
  // ------------------------------------------------------------------
  methods.processSale = async (req: Request, res: Response) => {
    const { id } = req.params;
    const body = req.body || {};
    const adminId = (req as AuthenticatedRequest).admin?._id;

    const pos = await Model.findOne({ _id: id, removed: false }).exec();
    if (!pos) {
      return res.status(404).json({ success: false, result: null, message: 'POS not found' });
    }

    const stockService = require('@/services/stockService');

    try {
      // Resolve the order: either settle an existing held order or build a new one.
      let order: any = null;
      let items: any[] = [];
      let orderType = body.orderType || 'dine_in';
      let tableId = body.tableId;
      let customerName = body.customerName || 'Guest';
      let customerPhone = body.customerPhone || '';
      let customerId = body.customer;
      let notes = body.notes || '';

      if (body.orderId) {
        order = await POSOrderModel.findOne({ _id: body.orderId, posId: id, removed: false }).exec();
        if (!order) {
          return res.status(404).json({ success: false, result: null, message: 'Order not found' });
        }
        items = (order.items || []).map((item: any) => item.toObject ? item.toObject() : item);
        orderType = order.orderType || orderType;
        const rawTable = order.table as unknown;
        tableId =
          (rawTable && typeof rawTable === 'object'
            ? (rawTable as { _id?: string })._id
            : (rawTable as string)) || tableId;
        customerName = order.customer?.name || customerName;
        customerPhone = order.customer?.phone || customerPhone;
        customerId = order.customer?._id || customerId;
        notes = order.notes || notes;
      } else {
        items = await resolveOrderItems(body.items || []);
      }

      if (items.length === 0) {
        return res.status(400).json({ success: false, result: null, message: 'No items in order' });
      }

      const totals = summarizeItems(items, pos, {
        taxRate: body.taxRate,
        serviceChargeRate: body.serviceChargeRate,
        discount: body.discount,
        tip: body.tip,
      });

      // Determine settlement lines.
      const paymentInput: { method?: string; amount?: number; ref?: string }[] =
        Array.isArray(body.payments) && body.payments.length > 0
          ? body.payments
          : [{ method: body.paymentMethod || 'cash', amount: totals.total, ref: '' }];

      const payments = paymentInput.map((p) => ({
        method: ['cash', 'card', 'mobile', 'other'].includes(String(p.method)) ? String(p.method) : 'cash',
        amount: round2(Number(p.amount) || 0),
        ref: p.ref || '',
      }));
      const paidTotal = round2(payments.reduce((sum, p) => calculate.add(sum, p.amount), 0));
      const paymentStatus: 'paid' | 'partially' | 'unpaid' =
        paidTotal >= totals.total - 0.005 ? 'paid' : paidTotal > 0 ? 'partially' : 'unpaid';

      const cashTendered = Number(body.cashTendered) || 0;
      const cashPaid = payments.filter((p) => p.method === 'cash').reduce((s, p) => calculate.add(s, p.amount), 0);
      const change = cashTendered > cashPaid ? round2(calculate.sub(cashTendered, cashPaid)) : 0;

      // Validate stock before mutating anything.
      for (const item of items) {
        if (!item.product) continue;
        const product = await ProductModel.findOne({ _id: item.product, removed: false }).exec();
        if (!product) throw new Error(`Product not found: ${item.itemName}`);
        if (product.trackStock && !product.allowBackorder) {
          const available = (product.stockQuantity || 0) - (product.reservedQuantity || 0);
          if (available < item.quantity) {
            throw new Error(`Insufficient stock for "${product.name}". Available: ${available}`);
          }
        }
      }

      // Resolve / create the client.
      const client = await resolveClient({ customer: customerId, customerName, customerPhone, adminId });

      // Reserve the next invoice number atomically.
      const invoiceNumber = await nextNumber('last_invoice_number', () => Date.now());
      const currentYear = new Date().getFullYear();

      const invoiceItems = items.map((item) => {
        const modifierText = (item.modifiers || [])
          .map((m: any) => `${m.group}: ${m.option}`)
          .join(', ');
        const description = [modifierText, item.note].filter(Boolean).join(' • ');
        return {
          product: item.product,
          productSnapshot: { name: item.itemName, price: item.price },
          itemName: modifierText ? `${item.itemName} (${modifierText})` : item.itemName,
          description,
          quantity: item.quantity,
          price: item.price,
          total: item.total,
        };
      });

      const invoice = await new InvoiceModel({
        createdBy: adminId,
        date: new Date(),
        expiredDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
        ...(client ? { client: client._id } : { isGuest: true }),
        items: invoiceItems,
        taxRate: totals.taxRate,
        subTotal: totals.subTotal,
        taxTotal: totals.taxTotal,
        total: totals.total,
        currency: pos.config?.currency || 'USD',
        discount: totals.discount,
        status: 'sent',
        notes: `POS Sale (${orderType})${notes ? ': ' + notes : ''}${totals.tip > 0 ? ` (Tip: ${totals.tip})` : ''}`,
        number: invoiceNumber,
        year: currentYear,
      }).save();

      // Deduct stock (atomic; restore on any later failure).
      const deducted: { productId: string; quantity: number }[] = [];
      try {
        for (const item of items) {
          if (!item.product) continue;
          await stockService.deductStock({
            productId: item.product,
            quantity: item.quantity,
            reference: invoice._id.toString(),
            referenceModel: 'Invoice',
            notes: `POS Sale - ${pos.name}`,
            createdBy: adminId,
          });
          deducted.push({ productId: item.product, quantity: item.quantity });
        }
      } catch (stockError) {
        // Roll back the invoice and any stock already deducted.
        for (const d of deducted) {
          await stockService.restoreStock({
            productId: d.productId,
            quantity: d.quantity,
            reference: invoice._id.toString(),
            referenceModel: 'Invoice',
            notes: 'POS sale rollback',
            createdBy: adminId,
          });
        }
        await InvoiceModel.findOneAndUpdate({ _id: invoice._id }, { removed: true });
        throw stockError;
      }

      // Create Payment documents.
      const paymentIds: string[] = [];
      let paymentNumber = await nextNumber('last_payment_number', () => Date.now());
      for (const line of payments) {
        if (line.amount <= 0) continue;
        const payment = await new PaymentModel({
          createdBy: adminId,
          number: paymentNumber++,
          ...(client ? { client: client._id } : { isGuest: true }),
          invoice: invoice._id,
          date: new Date(),
          amount: line.amount,
          currency: pos.config?.currency || 'USD',
          ref: line.ref || '',
          description: `POS ${line.method} payment`,
        }).save();
        paymentIds.push(payment._id);
      }

      const finalPaymentStatus = paymentStatus;
      const updatedInvoice = await InvoiceModel.findOneAndUpdate(
        { _id: invoice._id },
        {
          $set: {
            payment: paymentIds,
            credit: paidTotal,
            paymentStatus: finalPaymentStatus,
          },
        },
        { new: true }
      ).exec();

      const openShift = await POSShiftModel.findOne({ posId: id, status: 'open', removed: false }).exec();

      // Persist the order record (create if selling directly).
      if (!order) {
        const orderNumber = await nextNumber('last_pos_order_number', () =>
          Math.floor(Date.now() / 1000) % 100000
        );
        order = new POSOrderModel({
          posId: id,
          orderNumber,
          orderType,
          table: tableId || undefined,
          customer: { _id: client?._id, name: customerName || client?.name || 'Guest', phone: customerPhone || client?.phone || '' },
          items,
          ...totals,
          currency: pos.config?.currency || 'USD',
          status: 'completed',
          kitchenStatus: 'served',
          payments,
          paidTotal,
          paymentStatus: finalPaymentStatus,
          invoice: invoice._id,
          shift: openShift?._id,
          notes,
          createdBy: adminId,
        });
        await order.save();
      } else {
        order.status = 'completed';
        order.kitchenStatus = 'served';
        order.payments = payments;
        order.paidTotal = paidTotal;
        order.paymentStatus = finalPaymentStatus;
        order.invoice = invoice._id;
        Object.assign(order, totals);
        order.currency = pos.config?.currency || 'USD';
        order.updated = new Date();
        await order.save();
      }

      // Free the table.
      if (tableId) {
        await POSTableModel.findOneAndUpdate(
          { _id: tableId },
          { status: 'cleaning', currentOrder: undefined, updated: new Date() }
        ).exec();
      }

      // Loyalty stamp.
      let loyalty = null;
      if (customerPhone) {
        loyalty = await POSLoyaltyModel.findOne({ posId: id, removed: false, phone: customerPhone }).exec();
        if (!loyalty) {
          loyalty = await new POSLoyaltyModel({
            posId: id,
            name: customerName || 'POS Customer',
            phone: customerPhone,
            stamps: 0,
            createdBy: adminId,
          }).save();
        }
        loyalty.name = customerName || loyalty.name;
        loyalty.stamps = (loyalty.stamps || 0) + 1;
        loyalty.totalOrders = (loyalty.totalOrders || 0) + 1;
        loyalty.totalSpent = round2(calculate.add(loyalty.totalSpent || 0, totals.total));
        loyalty.lastOrderAt = new Date();
        for (const item of items) {
          if (item.itemName && !(loyalty.favoriteItems || []).includes(item.itemName)) {
            if ((loyalty.favoriteItems || []).length < 12) loyalty.favoriteItems.push(item.itemName);
          }
        }
        if (loyalty.stamps >= (loyalty.rewardThreshold || 9)) {
          loyalty.stamps = loyalty.stamps - (loyalty.rewardThreshold || 9);
          loyalty.rewardsAvailable = (loyalty.rewardsAvailable || 0) + 1;
          loyalty.totalRewards = (loyalty.totalRewards || 0) + 1;
        }
        loyalty.updated = new Date();
        await loyalty.save();
      }

      return res.status(200).json({
        success: true,
        result: {
          invoice: updatedInvoice,
          order,
          change,
          paidTotal,
          paymentStatus: finalPaymentStatus,
          loyalty,
        },
        message: 'Sale processed successfully',
      });
    } catch (error: unknown) {
      const err = error as { message?: string; status?: number };
      return res.status(err?.status || 500).json({
        success: false,
        result: null,
        message: err?.message || 'Failed to process sale',
      });
    }
  };

  // ------------------------------------------------------------------
  // Analytics
  // ------------------------------------------------------------------
  methods.getAnalytics = async (req: Request, res: Response) => {
    const { id } = req.params;
    const { from, to } = req.query as Record<string, string>;

    const match: Record<string, any> = { posId: new mongoose.Types.ObjectId(id), removed: false, status: 'completed' };
    if (from || to) {
      match.created = {};
      if (from) match.created.$gte = new Date(from);
      if (to) match.created.$lte = new Date(to);
    }

    const orders = await POSOrderModel.find(match).exec();

    let totalSales = 0;
    let totalTips = 0;
    let totalDiscounts = 0;
    const byPayment: Record<string, number> = { cash: 0, card: 0, mobile: 0, other: 0 };
    const byOrderType: Record<string, number> = { dine_in: 0, takeaway: 0, delivery: 0 };
    const byHour: Record<string, number> = {};
    const itemCounts: Record<string, { name: string; quantity: number; revenue: number }> = {};

    for (const order of orders) {
      totalSales = calculate.add(totalSales, order.total || 0);
      totalTips = calculate.add(totalTips, order.tip || 0);
      totalDiscounts = calculate.add(totalDiscounts, order.discount || 0);
      byOrderType[order.orderType || 'dine_in'] = (byOrderType[order.orderType || 'dine_in'] || 0) + 1;
      const hour = order.created ? new Date(order.created).getHours() : 0;
      byHour[String(hour)] = (byHour[String(hour)] || 0) + 1;

      for (const payment of order.payments || []) {
        const key = payment.method || 'other';
        byPayment[key] = calculate.add(byPayment[key] || 0, payment.amount || 0);
      }
      for (const item of order.items || []) {
        const key = item.itemName || 'Item';
        if (!itemCounts[key]) itemCounts[key] = { name: key, quantity: 0, revenue: 0 };
        itemCounts[key].quantity += item.quantity || 0;
        itemCounts[key].revenue = calculate.add(itemCounts[key].revenue, item.total || 0);
      }
    }

    const topItems = Object.values(itemCounts)
      .sort((a, b) => b.quantity - a.quantity)
      .slice(0, 10);

    const hourly = Array.from({ length: 24 }).map((_, hour) => ({
      hour,
      orders: byHour[String(hour)] || 0,
    }));

    return res.status(200).json({
      success: true,
      result: {
        orderCount: orders.length,
        totalSales: round2(totalSales),
        totalTips: round2(totalTips),
        totalDiscounts: round2(totalDiscounts),
        averageTicket: orders.length ? round2(calculate.divide(totalSales, orders.length)) : 0,
        byPayment,
        byOrderType,
        hourly,
        topItems,
      },
      message: 'POS analytics',
    });
  };

  return methods;
}

module.exports = modelController();

export {};
