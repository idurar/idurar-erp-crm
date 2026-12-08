const mongoose = require('mongoose');
const createCRUDController = require('@/controllers/middlewaresControllers/createCRUDController');

const ProductModel = mongoose.model('Product');
const ProductCategoryModel = mongoose.model('ProductCategory');
const InventoryStockModel = mongoose.model('InventoryStock');
const ClientModel = mongoose.model('Client');

import type { Request, Response } from 'express';
import type { AuthenticatedRequest } from '@/types/common';

function modelController() {
  const Model = mongoose.model('POS');
  const methods = createCRUDController('POS');

  // Initialize POS with sample data (coffee shop or pizza)
  methods.initializeSample = async (req: Request, res: Response) => {
    const { type = 'coffee_shop' } = req.body;

    const session = await mongoose.startSession();
    session.startTransaction();

    try {
      // Create POS config
      const posConfig = {
        name: type === 'pizza' ? 'Pizza Palace POS' : 'Coffee Corner POS',
        type,
        config: {
          currency: 'USD',
          taxRate: 8.5,
          receiptFooter: type === 'pizza' ? 'Thank you for choosing Pizza Palace!' : 'Thank you for visiting Coffee Corner!',
          enableTips: true,
          tipPercentages: [10, 15, 20],
          requireCustomer: false,
          printReceipt: true,
        },
        categories: type === 'pizza'
          ? [
              { name: 'Pizzas', color: '#e74c3c', icon: '🍕', sortOrder: 1 },
              { name: 'Sides', color: '#f39c12', icon: '🍟', sortOrder: 2 },
              { name: 'Drinks', color: '#3498db', icon: '🥤', sortOrder: 3 },
              { name: 'Desserts', color: '#9b59b6', icon: '🍰', sortOrder: 4 },
            ]
          : [
              { name: 'Hot Coffee', color: '#8B4513', icon: '☕', sortOrder: 1 },
              { name: 'Cold Coffee', color: '#3498db', icon: '🧊', sortOrder: 2 },
              { name: 'Tea', color: '#27ae60', icon: '🍵', sortOrder: 3 },
              { name: 'Pastries', color: '#f39c12', icon: '🥐', sortOrder: 4 },
              { name: 'Add-ons', color: '#9b59b6', icon: '🥛', sortOrder: 5 },
            ],
        createdBy: (req as AuthenticatedRequest).admin?._id,
      };

      const pos = await new Model(posConfig).save({ session });

      // Create Product Categories
      const categories = await ProductCategoryModel.insertMany(
        posConfig.categories.map((cat: any, index: number) => ({
          name: cat.name,
          enabled: true,
          createdBy: posConfig.createdBy,
        })),
        { session }
      );

      // Create sample products
      const productsData = type === 'pizza'
        ? [
            // Pizzas
            { name: 'Margherita', sku: 'PIZ-001', description: 'Classic tomato, mozzarella, basil', category: categories[0]._id, price: 12.99, costPrice: 4.50, stockQuantity: 50, minStock: 10, unit: 'pcs', taxRate: 8.5, trackStock: true },
            { name: 'Pepperoni', sku: 'PIZ-002', description: 'Pepperoni, mozzarella, tomato sauce', category: categories[0]._id, price: 14.99, costPrice: 5.00, stockQuantity: 50, minStock: 10, unit: 'pcs', taxRate: 8.5, trackStock: true },
            { name: 'BBQ Chicken', sku: 'PIZ-003', description: 'BBQ sauce, chicken, red onions, cilantro', category: categories[0]._id, price: 16.99, costPrice: 6.00, stockQuantity: 30, minStock: 8, unit: 'pcs', taxRate: 8.5, trackStock: true },
            { name: 'Vegetarian', sku: 'PIZ-004', description: 'Bell peppers, mushrooms, olives, onions', category: categories[0]._id, price: 15.99, costPrice: 5.50, stockQuantity: 40, minStock: 10, unit: 'pcs', taxRate: 8.5, trackStock: true },
            { name: 'Meat Lovers', sku: 'PIZ-005', description: 'Pepperoni, sausage, bacon, ham', category: categories[0]._id, price: 17.99, costPrice: 6.50, stockQuantity: 30, minStock: 8, unit: 'pcs', taxRate: 8.5, trackStock: true },
            // Sides
            { name: 'Garlic Bread', sku: 'SID-001', description: 'Toasted bread with garlic butter', category: categories[1]._id, price: 4.99, costPrice: 1.50, stockQuantity: 100, minStock: 20, unit: 'pcs', taxRate: 8.5, trackStock: true },
            { name: 'Chicken Wings', sku: 'SID-002', description: '8pcs Buffalo or BBQ wings', category: categories[1]._id, price: 9.99, costPrice: 3.50, stockQuantity: 50, minStock: 15, unit: 'pcs', taxRate: 8.5, trackStock: true },
            { name: 'Caesar Salad', sku: 'SID-003', description: 'Romaine, croutons, parmesan, caesar dressing', category: categories[1]._id, price: 7.99, costPrice: 2.50, stockQuantity: 40, minStock: 10, unit: 'pcs', taxRate: 8.5, trackStock: true },
            // Drinks
            { name: 'Coca Cola', sku: 'DRK-001', description: '330ml can', category: categories[2]._id, price: 2.49, costPrice: 0.80, stockQuantity: 200, minStock: 50, unit: 'pcs', taxRate: 8.5, trackStock: true },
            { name: 'Sprite', sku: 'DRK-002', description: '330ml can', category: categories[2]._id, price: 2.49, costPrice: 0.80, stockQuantity: 200, minStock: 50, unit: 'pcs', taxRate: 8.5, trackStock: true },
            { name: 'Bottled Water', sku: 'DRK-003', description: '500ml', category: categories[2]._id, price: 1.99, costPrice: 0.50, stockQuantity: 300, minStock: 50, unit: 'pcs', taxRate: 8.5, trackStock: true },
            // Desserts
            { name: 'Chocolate Lava Cake', sku: 'DST-001', description: 'Warm chocolate cake with vanilla ice cream', category: categories[3]._id, price: 6.99, costPrice: 2.50, stockQuantity: 30, minStock: 8, unit: 'pcs', taxRate: 8.5, trackStock: true },
            { name: 'Tiramisu', sku: 'DST-002', description: 'Classic Italian dessert', category: categories[3]._id, price: 5.99, costPrice: 2.00, stockQuantity: 25, minStock: 8, unit: 'pcs', taxRate: 8.5, trackStock: true },
          ]
        : [
            // Hot Coffee
            { name: 'Espresso', sku: 'COF-001', description: 'Single shot of rich espresso', category: categories[0]._id, price: 2.50, costPrice: 0.30, stockQuantity: 1000, minStock: 200, unit: 'pcs', taxRate: 8.5, trackStock: false },
            { name: 'Double Espresso', sku: 'COF-002', description: 'Double shot of rich espresso', category: categories[0]._id, price: 3.50, costPrice: 0.50, stockQuantity: 1000, minStock: 200, unit: 'pcs', taxRate: 8.5, trackStock: false },
            { name: 'Americano', sku: 'COF-003', description: 'Espresso with hot water', category: categories[0]._id, price: 3.00, costPrice: 0.30, stockQuantity: 1000, minStock: 200, unit: 'pcs', taxRate: 8.5, trackStock: false },
            { name: 'Cappuccino', sku: 'COF-004', description: 'Espresso, steamed milk, foam', category: categories[0]._id, price: 4.50, costPrice: 0.80, stockQuantity: 1000, minStock: 200, unit: 'pcs', taxRate: 8.5, trackStock: false },
            { name: 'Latte', sku: 'COF-005', description: 'Espresso with steamed milk', category: categories[0]._id, price: 4.50, costPrice: 0.80, stockQuantity: 1000, minStock: 200, unit: 'pcs', taxRate: 8.5, trackStock: false },
            { name: 'Flat White', sku: 'COF-006', description: 'Espresso with microfoam milk', category: categories[0]._id, price: 4.75, costPrice: 0.80, stockQuantity: 1000, minStock: 200, unit: 'pcs', taxRate: 8.5, trackStock: false },
            { name: 'Mocha', sku: 'COF-007', description: 'Espresso, chocolate, steamed milk', category: categories[0]._id, price: 5.00, costPrice: 1.00, stockQuantity: 1000, minStock: 200, unit: 'pcs', taxRate: 8.5, trackStock: false },
            // Cold Coffee
            { name: 'Iced Americano', sku: 'COF-008', description: 'Espresso over ice with water', category: categories[1]._id, price: 3.50, costPrice: 0.30, stockQuantity: 1000, minStock: 200, unit: 'pcs', taxRate: 8.5, trackStock: false },
            { name: 'Iced Latte', sku: 'COF-009', description: 'Espresso over ice with milk', category: categories[1]._id, price: 4.75, costPrice: 0.80, stockQuantity: 1000, minStock: 200, unit: 'pcs', taxRate: 8.5, trackStock: false },
            { name: 'Cold Brew', sku: 'COF-010', description: 'Steeped 18 hours, smooth & strong', category: categories[1]._id, price: 4.50, costPrice: 0.60, stockQuantity: 500, minStock: 100, unit: 'pcs', taxRate: 8.5, trackStock: true },
            { name: 'Frappuccino', sku: 'COF-011', description: 'Blended coffee with ice cream', category: categories[1]._id, price: 5.50, costPrice: 1.20, stockQuantity: 200, minStock: 50, unit: 'pcs', taxRate: 8.5, trackStock: true },
            // Tea
            { name: 'Earl Grey', sku: 'TEA-001', description: 'Classic bergamot black tea', category: categories[2]._id, price: 3.00, costPrice: 0.25, stockQuantity: 500, minStock: 100, unit: 'pcs', taxRate: 8.5, trackStock: true },
            { name: 'Green Tea', sku: 'TEA-002', description: 'Premium Japanese green tea', category: categories[2]._id, price: 3.00, costPrice: 0.25, stockQuantity: 500, minStock: 100, unit: 'pcs', taxRate: 8.5, trackStock: true },
            { name: 'Chai Latte', sku: 'TEA-003', description: 'Spiced tea with steamed milk', category: categories[2]._id, price: 4.50, costPrice: 0.70, stockQuantity: 500, minStock: 100, unit: 'pcs', taxRate: 8.5, trackStock: false },
            // Pastries
            { name: 'Croissant', sku: 'PAS-001', description: 'Buttery, flaky French croissant', category: categories[3]._id, price: 3.50, costPrice: 1.00, stockQuantity: 50, minStock: 10, unit: 'pcs', taxRate: 8.5, trackStock: true },
            { name: 'Chocolate Croissant', sku: 'PAS-002', description: 'Croissant filled with chocolate', category: categories[3]._id, price: 4.00, costPrice: 1.20, stockQuantity: 40, minStock: 10, unit: 'pcs', taxRate: 8.5, trackStock: true },
            { name: 'Cinnamon Roll', sku: 'PAS-003', description: 'Warm cinnamon roll with icing', category: categories[3]._id, price: 4.50, costPrice: 1.30, stockQuantity: 30, minStock: 8, unit: 'pcs', taxRate: 8.5, trackStock: true },
            { name: 'Blueberry Muffin', sku: 'PAS-004', description: 'Fresh blueberry muffin', category: categories[3]._id, price: 3.75, costPrice: 1.10, stockQuantity: 40, minStock: 10, unit: 'pcs', taxRate: 8.5, trackStock: true },
            // Add-ons
            { name: 'Extra Shot', sku: 'ADD-001', description: 'Additional espresso shot', category: categories[4]._id, price: 0.75, costPrice: 0.15, stockQuantity: 1000, minStock: 200, unit: 'pcs', taxRate: 8.5, trackStock: false },
            { name: 'Syrup (Vanilla/Caramel/Hazelnut)', sku: 'ADD-002', description: 'Flavored syrup pump', category: categories[4]._id, price: 0.50, costPrice: 0.10, stockQuantity: 1000, minStock: 200, unit: 'pcs', taxRate: 8.5, trackStock: false },
            { name: 'Oat Milk', sku: 'ADD-003', description: 'Oat milk alternative', category: categories[4]._id, price: 0.75, costPrice: 0.20, stockQuantity: 200, minStock: 50, unit: 'pcs', taxRate: 8.5, trackStock: true },
            { name: 'Almond Milk', sku: 'ADD-004', description: 'Almond milk alternative', category: categories[4]._id, price: 0.75, costPrice: 0.20, stockQuantity: 200, minStock: 50, unit: 'pcs', taxRate: 8.5, trackStock: true },
          ];

      const products = await ProductModel.insertMany(
        productsData.map(p => ({ ...p, createdBy: posConfig.createdBy, created: new Date(), updated: new Date() })),
        { session }
      );

      // Initialize inventory stock records for tracked products
      const trackedProducts = products.filter((p: any) => p.trackStock);
      if (trackedProducts.length > 0) {
        await InventoryStockModel.insertMany(
          trackedProducts.map((p: any) => ({
            product: p._id,
            type: 'in',
            quantity: p.stockQuantity,
            reference: pos._id.toString(),
            referenceModel: 'POS',
            notes: `Initial stock from POS setup (${type})`,
            createdBy: posConfig.createdBy,
            created: new Date(),
            updated: new Date(),
          })),
          { session }
        );
      }

      await session.commitTransaction();

      return res.status(200).json({
        success: true,
        result: { pos, categories, products: products.length },
        message: `${type === 'pizza' ? 'Pizza Palace' : 'Coffee Corner'} POS initialized with sample data`,
      });
    } catch (error: unknown) {
      await session.abortTransaction();
      const err = error as { message?: string };
      return res.status(500).json({
        success: false,
        result: null,
        message: err?.message || 'Failed to initialize POS sample data',
      });
    } finally {
      session.endSession();
    }
  };

  // Get POS menu (categories with products)
  methods.getMenu = async (req: Request, res: Response) => {
    const { id } = req.params;
    const pos = await Model.findOne({ _id: id, removed: false }).exec();
    if (!pos) {
      return res.status(404).json({ success: false, result: null, message: 'POS not found' });
    }

    const categories = await ProductCategoryModel.find({ removed: false, enabled: true }).sort({ created: 1 }).exec();
    const products = await ProductModel.find({ removed: false, enabled: true }).populate('category', 'name').exec();

    const menu = categories.map((cat: any) => ({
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
          trackStock: p.trackStock,
          stockQuantity: p.stockQuantity,
          availableQuantity: p.availableQuantity,
          allowBackorder: p.allowBackorder,
        })),
    })).filter((c: any) => c.products.length > 0);

    return res.status(200).json({ success: true, result: { pos, menu }, message: 'POS menu retrieved' });
  };

  // Process POS sale (creates invoice + deducts stock)
  methods.processSale = async (req: Request, res: Response) => {
    const { id } = req.params;
    const { items, paymentMethod = 'cash', tip = 0, customer = null, notes = '' } = req.body;

    if (!items || items.length === 0) {
      return res.status(400).json({ success: false, result: null, message: 'No items in order' });
    }

    const pos = await Model.findOne({ _id: id, removed: false }).exec();
    if (!pos) {
      return res.status(404).json({ success: false, result: null, message: 'POS not found' });
    }

    const session = await mongoose.startSession();
    session.startTransaction();

    try {
      const InvoiceModel = mongoose.model('Invoice');
      const ProductModel = mongoose.model('Product');
      const stockService = require('@/services/stockService');
      const { calculate } = require('@/helpers');
      const { increaseBySettingKey } = require('@/middlewares/settings');

      let subTotal = 0;
      const processedItems = [];

      for (const item of items) {
        const product = await ProductModel.findOne({ _id: item.productId, removed: false }).session(session).exec();
        if (!product) throw new Error(`Product not found: ${item.productId}`);

        const quantity = item.quantity || 1;
        const price = item.price !== undefined ? item.price : product.price;
        const itemTotal = calculate.multiply(quantity, price);

        // Check stock
        if (product.trackStock) {
          const available = (product.stockQuantity || 0) - (product.reservedQuantity || 0);
          if (available < quantity && !product.allowBackorder) {
            throw new Error(`Insufficient stock for "${product.name}". Available: ${available}`);
          }
        }

        processedItems.push({
          product: product._id,
          productSnapshot: { name: product.name, price: product.price },
          itemName: product.name,
          description: product.description,
          quantity,
          price,
          total: itemTotal,
        });

        subTotal = calculate.add(subTotal, itemTotal);
      }

      const taxRate = pos.config?.taxRate || 0;
      const taxTotal = calculate.multiply(subTotal, taxRate / 100);
      const total = calculate.add(calculate.add(subTotal, taxTotal), tip);

      // Get or create a walk-in client
      let clientId = customer;
      if (customer && !mongoose.Types.ObjectId.isValid(customer)) {
        // Check if walk-in client exists
        let walkInClient = await ClientModel.findOne({ name: 'Walk-in Customer', removed: false }).session(session).exec();
        if (!walkInClient) {
          walkInClient = await new ClientModel({
            name: 'Walk-in Customer',
            email: 'walkin@pos.local',
            phone: '',
            address: '',
            createdBy: (req as AuthenticatedRequest).admin?._id,
          }).save({ session });
        }
        clientId = walkInClient._id;
      } else if (!customer) {
        clientId = (req as AuthenticatedRequest).admin?._id;
      }

      // Get next invoice number
      const SettingModel = mongoose.model('Setting');
      const invoiceNumberSetting = await SettingModel.findOne({ settingKey: 'last_invoice_number' }).session(session).exec();
      const nextInvoiceNumber = (invoiceNumberSetting?.settingValue || 0) + 1;
      const currentYear = new Date().getFullYear();

      const invoice = await new InvoiceModel({
        createdBy: (req as AuthenticatedRequest).admin?._id,
        date: new Date(),
        expiredDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
        client: clientId,
        items: processedItems,
        taxRate,
        subTotal,
        taxTotal,
        total,
        currency: pos.config?.currency || 'USD',
        discount: 0,
        status: 'sent',
        notes: `POS Sale${notes ? ': ' + notes : ''}${tip > 0 ? ` (Tip: ${tip})` : ''}`,
        number: nextInvoiceNumber,
        year: currentYear,
      }).save({ session });

      // Deduct stock
      for (const item of processedItems) {
        if (item.product && item.quantity) {
          await stockService.deductStock({
            productId: item.product,
            quantity: item.quantity,
            reference: invoice._id.toString(),
            referenceModel: 'Invoice',
            notes: `POS Sale - ${pos.name}`,
            createdBy: (req as AuthenticatedRequest).admin?._id,
            session,
          });
        }
      }

      increaseBySettingKey({ settingKey: 'last_invoice_number' });

      await session.commitTransaction();

      return res.status(200).json({
        success: true,
        result: { invoice, pos },
        message: 'Sale processed successfully',
      });
    } catch (error: unknown) {
      await session.abortTransaction();
      const err = error as { message?: string };
      return res.status(500).json({
        success: false,
        result: null,
        message: err?.message || 'Failed to process sale',
      });
    } finally {
      session.endSession();
    }
  };

  return methods;
}

module.exports = modelController();

export {};