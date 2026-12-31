const mongoose = require('mongoose');

const InvoiceModel = mongoose.model('Invoice');
const PaymentModel = mongoose.model('Payment');
const ProductModel = mongoose.model('Product');
const ClientModel = mongoose.model('Client');
const SalesOrderModel = mongoose.model('SalesOrder');
const QuoteModel = mongoose.model('Quote');
const InventoryStockModel = mongoose.model('InventoryStock');

import type { Request, Response } from 'express';
import type { AuthenticatedRequest } from '@/types/common';

// Invoices in these statuses are not sales: they count neither as revenue nor as money owed.
const EXCLUDED_INVOICE_STATUSES = ['draft', 'cancelled', 'refunded'];

const dashboardController = {
  // Get overview statistics
  getOverview: async (req: Request, res: Response) => {
    try {
      const now = new Date();
      const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
      const startOfLastMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1);
      const endOfLastMonth = new Date(now.getFullYear(), now.getMonth(), 0, 23, 59, 59);
      const startOfWeek = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
      const startOfYear = new Date(now.getFullYear(), 0, 1);

      // Revenue this month
      const invoicesThisMonth = await InvoiceModel.aggregate([
        { $match: { removed: false, created: { $gte: startOfMonth }, status: { $nin: EXCLUDED_INVOICE_STATUSES } } },
        { $group: { _id: null, total: { $sum: '$total' }, count: { $sum: 1 } } },
      ]);

      // Revenue last month
      const invoicesLastMonth = await InvoiceModel.aggregate([
        { $match: { removed: false, created: { $gte: startOfLastMonth, $lte: endOfLastMonth }, status: { $nin: EXCLUDED_INVOICE_STATUSES } } },
        { $group: { _id: null, total: { $sum: '$total' }, count: { $sum: 1 } } },
      ]);

      // Revenue this week
      const invoicesThisWeek = await InvoiceModel.aggregate([
        { $match: { removed: false, created: { $gte: startOfWeek }, status: { $nin: EXCLUDED_INVOICE_STATUSES } } },
        { $group: { _id: null, total: { $sum: '$total' }, count: { $sum: 1 } } },
      ]);

      // Revenue this year
      const invoicesThisYear = await InvoiceModel.aggregate([
        { $match: { removed: false, created: { $gte: startOfYear }, status: { $nin: EXCLUDED_INVOICE_STATUSES } } },
        { $group: { _id: null, total: { $sum: '$total' }, count: { $sum: 1 } } },
      ]);

      // Outstanding (unpaid + partially paid)
      const outstanding = await InvoiceModel.aggregate([
        { $match: { removed: false, status: { $nin: EXCLUDED_INVOICE_STATUSES }, paymentStatus: { $in: ['unpaid', 'partially'] } } },
        { $group: { _id: null, total: { $sum: { $subtract: ['$total', '$credit'] } }, count: { $sum: 1 } } },
      ]);

      // Overdue invoices
      const overdue = await InvoiceModel.aggregate([
        { $match: { removed: false, status: { $nin: EXCLUDED_INVOICE_STATUSES }, paymentStatus: { $in: ['unpaid', 'partially'] }, expiredDate: { $lt: now } } },
        { $group: { _id: null, total: { $sum: { $subtract: ['$total', '$credit'] } }, count: { $sum: 1 } } },
      ]);

      // Products count
      const lowStockAgg = await ProductModel.aggregate([
        { $match: { removed: false, enabled: true, trackStock: true } },
        {
          $addFields: {
            availableQuantity: {
              $subtract: ['$stockQuantity', { $ifNull: ['$reservedQuantity', 0] }],
            },
          },
        },
        { $match: { $expr: { $lte: ['$availableQuantity', '$minStock'] } } },
        { $count: 'total' },
      ]);
      const outOfStockAgg = await ProductModel.aggregate([
        { $match: { removed: false, enabled: true, trackStock: true } },
        {
          $addFields: {
            availableQuantity: {
              $subtract: ['$stockQuantity', { $ifNull: ['$reservedQuantity', 0] }],
            },
          },
        },
        { $match: { $expr: { $eq: ['$availableQuantity', 0] } } },
        { $count: 'total' },
      ]);
      const [totalProducts] = await Promise.all([
        ProductModel.countDocuments({ removed: false, enabled: true }),
      ]);
      const lowStockProducts = lowStockAgg[0]?.total || 0;
      const outOfStockProducts = outOfStockAgg[0]?.total || 0;

      // Customers
      const [totalCustomers, newCustomersThisMonth] = await Promise.all([
        ClientModel.countDocuments({ removed: false }),
        ClientModel.countDocuments({ removed: false, created: { $gte: startOfMonth } }),
      ]);

      // Sales Orders
      const [totalSalesOrders, pendingSalesOrders] = await Promise.all([
        SalesOrderModel.countDocuments({ removed: false }),
        SalesOrderModel.countDocuments({ removed: false, status: { $in: ['draft', 'pending'] } }),
      ]);

      // Quotes
      const [totalQuotes, pendingQuotes] = await Promise.all([
        QuoteModel.countDocuments({ removed: false }),
        QuoteModel.countDocuments({ removed: false, status: { $in: ['draft', 'pending', 'sent'] } }),
      ]);

      // Recent activities
      const recentInvoices = await InvoiceModel.find({ removed: false })
        .sort({ created: -1 })
        .limit(5)
        .populate('client', 'name')
        .select('number total paymentStatus status created')
        .exec();

      const recentPayments = await PaymentModel.find({ removed: false })
        .sort({ created: -1 })
        .limit(5)
        .populate('client', 'name')
        .select('number amount paymentMethod created')
        .exec();

      const currentMonthRevenue = invoicesThisMonth[0]?.total || 0;
      const lastMonthRevenue = invoicesLastMonth[0]?.total || 0;
      const revenueChange = lastMonthRevenue > 0
        ? ((currentMonthRevenue - lastMonthRevenue) / lastMonthRevenue * 100).toFixed(1)
        : currentMonthRevenue > 0 ? 100 : 0;

      return res.status(200).json({
        success: true,
        result: {
          revenue: {
            thisMonth: currentMonthRevenue,
            lastMonth: lastMonthRevenue,
            thisWeek: invoicesThisWeek[0]?.total || 0,
            thisYear: invoicesThisYear[0]?.total || 0,
            changePercent: Number(revenueChange),
          },
          invoices: {
            thisMonth: invoicesThisMonth[0]?.count || 0,
            thisWeek: invoicesThisWeek[0]?.count || 0,
          },
          outstanding: {
            amount: outstanding[0]?.total || 0,
            count: outstanding[0]?.count || 0,
          },
          overdue: {
            amount: overdue[0]?.total || 0,
            count: overdue[0]?.count || 0,
          },
          products: {
            total: totalProducts,
            lowStock: lowStockProducts,
            outOfStock: outOfStockProducts,
          },
          customers: {
            total: totalCustomers,
            newThisMonth: newCustomersThisMonth,
          },
          salesOrders: {
            total: totalSalesOrders,
            pending: pendingSalesOrders,
          },
          quotes: {
            total: totalQuotes,
            pending: pendingQuotes,
          },
          recentActivity: {
            invoices: recentInvoices,
            payments: recentPayments,
          },
        },
        message: 'Dashboard overview retrieved',
      });
    } catch (error: unknown) {
      const err = error as { message?: string };
      return res.status(500).json({
        success: false,
        result: null,
        message: err?.message || 'Failed to get dashboard overview',
      });
    }
  },

  // Get revenue chart data (last 12 months)
  getRevenueChart: async (req: Request, res: Response) => {
    try {
      const now = new Date();
      const months = 12;
      const labels = [];
      const data = [];

      for (let i = months - 1; i >= 0; i--) {
        const date = new Date(now.getFullYear(), now.getMonth() - i, 1);
        const nextMonth = new Date(now.getFullYear(), now.getMonth() - i + 1, 1);
        const label = date.toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
        labels.push(label);

        const result = await InvoiceModel.aggregate([
          { $match: { removed: false, created: { $gte: date, $lt: nextMonth }, status: { $nin: EXCLUDED_INVOICE_STATUSES } } },
          { $group: { _id: null, total: { $sum: '$total' } } },
        ]);
        data.push(result[0]?.total || 0);
      }

      return res.status(200).json({
        success: true,
        result: { labels, data },
        message: 'Revenue chart data retrieved',
      });
    } catch (error: unknown) {
      const err = error as { message?: string };
      return res.status(500).json({
        success: false,
        result: null,
        message: err?.message || 'Failed to get revenue chart',
      });
    }
  },

  // Get top selling products
  getTopProducts: async (req: Request, res: Response) => {
    try {
      const limit = parseInt(req.query.limit as string) || 10;
      const days = parseInt(req.query.days as string) || 30;
      const startDate = new Date(Date.now() - days * 24 * 60 * 60 * 1000);

      const topProducts = await InvoiceModel.aggregate([
        { $match: { removed: false, created: { $gte: startDate }, status: { $nin: EXCLUDED_INVOICE_STATUSES } } },
        { $unwind: '$items' },
        { $match: { 'items.product': { $ne: null } } },
        {
          $group: {
            _id: '$items.product',
            name: { $first: '$items.itemName' },
            totalQuantity: { $sum: '$items.quantity' },
            totalRevenue: { $sum: '$items.total' },
            orderCount: { $sum: 1 },
          },
        },
        { $sort: { totalQuantity: -1 } },
        { $limit: limit },
        {
          $lookup: {
            from: 'products',
            localField: '_id',
            foreignField: '_id',
            as: 'product',
          },
        },
        { $unwind: { path: '$product', preserveNullAndEmptyArrays: true } },
        {
          $project: {
            _id: 1,
            name: 1,
            totalQuantity: 1,
            totalRevenue: 1,
            orderCount: 1,
            sku: '$product.sku',
            stockQuantity: '$product.stockQuantity',
            availableQuantity: '$product.availableQuantity',
          },
        },
      ]);

      return res.status(200).json({
        success: true,
        result: topProducts,
        message: 'Top products retrieved',
      });
    } catch (error: unknown) {
      const err = error as { message?: string };
      return res.status(500).json({
        success: false,
        result: null,
        message: err?.message || 'Failed to get top products',
      });
    }
  },

  // Get low stock alerts
  getLowStockAlerts: async (req: Request, res: Response) => {
    try {
      const lowStock = await ProductModel.aggregate([
        { $match: { removed: false, enabled: true, trackStock: true } },
        {
          $addFields: {
            availableQuantity: {
              $subtract: ['$stockQuantity', { $ifNull: ['$reservedQuantity', 0] }],
            },
          },
        },
        { $match: { $expr: { $lte: ['$availableQuantity', '$minStock'] } } },
        { $sort: { availableQuantity: 1 } },
        {
          $lookup: {
            from: 'productcategories',
            localField: 'category',
            foreignField: '_id',
            as: 'category',
          },
        },
        { $unwind: { path: '$category', preserveNullAndEmptyArrays: true } },
        {
          $project: {
            _id: 1,
            name: 1,
            sku: 1,
            stockQuantity: 1,
            reservedQuantity: 1,
            availableQuantity: 1,
            minStock: 1,
            unit: 1,
            price: 1,
            costPrice: 1,
            category: '$category.name',
          },
        },
      ]);

      const outOfStock = lowStock.filter((p: any) => p.availableQuantity === 0);
      const critical = lowStock.filter(
        (p: any) => p.availableQuantity > 0 && p.availableQuantity <= p.minStock * 0.5
      );
      const warning = lowStock.filter(
        (p: any) => p.availableQuantity > p.minStock * 0.5 && p.availableQuantity <= p.minStock
      );

      return res.status(200).json({
        success: true,
        result: {
          summary: {
            total: lowStock.length,
            outOfStock: outOfStock.length,
            critical: critical.length,
            warning: warning.length,
          },
          outOfStock,
          critical,
          warning,
        },
        message: 'Low stock alerts retrieved',
      });
    } catch (error: unknown) {
      const err = error as { message?: string };
      return res.status(500).json({
        success: false,
        result: null,
        message: err?.message || 'Failed to get low stock alerts',
      });
    }
  },

  // Get inventory valuation
  getInventoryValuation: async (req: Request, res: Response) => {
    try {
      const products = await ProductModel.find({
        removed: false,
        enabled: true,
        trackStock: true,
      })
        .select('name sku stockQuantity costPrice price category')
        .populate('category', 'name')
        .exec();

      let totalCostValue = 0;
      let totalRetailValue = 0;
      const byCategory: Record<string, { costValue: number; retailValue: number; count: number }> = {};

      for (const product of products) {
        const costValue = (product.stockQuantity || 0) * (product.costPrice || 0);
        const retailValue = (product.stockQuantity || 0) * (product.price || 0);
        totalCostValue += costValue;
        totalRetailValue += retailValue;

        const catName = product.category?.name || 'Uncategorized';
        if (!byCategory[catName]) {
          byCategory[catName] = { costValue: 0, retailValue: 0, count: 0 };
        }
        byCategory[catName].costValue += costValue;
        byCategory[catName].retailValue += retailValue;
        byCategory[catName].count += 1;
      }

      return res.status(200).json({
        success: true,
        result: {
          summary: {
            totalProducts: products.length,
            totalCostValue,
            totalRetailValue,
            potentialProfit: totalRetailValue - totalCostValue,
            marginPercent: totalRetailValue > 0 ? ((totalRetailValue - totalCostValue) / totalRetailValue * 100).toFixed(1) : 0,
          },
          byCategory,
          products: products.map((p: any) => ({
            _id: p._id,
            name: p.name,
            sku: p.sku,
            stockQuantity: p.stockQuantity,
            costPrice: p.costPrice,
            price: p.price,
            costValue: (p.stockQuantity || 0) * (p.costPrice || 0),
            retailValue: (p.stockQuantity || 0) * (p.price || 0),
            category: p.category?.name || 'Uncategorized',
          })),
        },
        message: 'Inventory valuation retrieved',
      });
    } catch (error: unknown) {
      const err = error as { message?: string };
      return res.status(500).json({
        success: false,
        result: null,
        message: err?.message || 'Failed to get inventory valuation',
      });
    }
  },

  // Get payment methods breakdown
  getPaymentBreakdown: async (req: Request, res: Response) => {
    try {
      const days = parseInt(req.query.days as string) || 30;
      const startDate = new Date(Date.now() - days * 24 * 60 * 60 * 1000);

      const payments = await PaymentModel.aggregate([
        { $match: { removed: false, created: { $gte: startDate } } },
        {
          $group: {
            _id: '$paymentMethod',
            total: { $sum: '$amount' },
            count: { $sum: 1 },
          },
        },
        { $sort: { total: -1 } },
      ]);

      const total = payments.reduce((sum: number, p: any) => sum + p.total, 0);

      return res.status(200).json({
        success: true,
        result: {
          total,
          breakdown: payments.map((p: any) => ({
            method: p._id || 'Unknown',
            amount: p.total,
            count: p.count,
            percentage: total > 0 ? ((p.total / total) * 100).toFixed(1) : 0,
          })),
        },
        message: 'Payment breakdown retrieved',
      });
    } catch (error: unknown) {
      const err = error as { message?: string };
      return res.status(500).json({
        success: false,
        result: null,
        message: err?.message || 'Failed to get payment breakdown',
      });
    }
  },

  // Get customer leaderboard
  getTopCustomers: async (req: Request, res: Response) => {
    try {
      const limit = parseInt(req.query.limit as string) || 10;
      const days = parseInt(req.query.days as string) || 365;
      const startDate = new Date(Date.now() - days * 24 * 60 * 60 * 1000);

      const topCustomers = await InvoiceModel.aggregate([
        { $match: { removed: false, created: { $gte: startDate }, status: { $nin: EXCLUDED_INVOICE_STATUSES } } },
        {
          $group: {
            _id: '$client',
            totalSpent: { $sum: '$total' },
            orderCount: { $sum: 1 },
            lastOrder: { $max: '$created' },
          },
        },
        { $sort: { totalSpent: -1 } },
        { $limit: limit },
        {
          $lookup: {
            from: 'clients',
            localField: '_id',
            foreignField: '_id',
            as: 'client',
          },
        },
        { $unwind: { path: '$client', preserveNullAndEmptyArrays: true } },
        {
          $project: {
            _id: 1,
            name: '$client.name',
            email: '$client.email',
            phone: '$client.phone',
            totalSpent: 1,
            orderCount: 1,
            lastOrder: 1,
          },
        },
      ]);

      return res.status(200).json({
        success: true,
        result: topCustomers,
        message: 'Top customers retrieved',
      });
    } catch (error: unknown) {
      const err = error as { message?: string };
      return res.status(500).json({
        success: false,
        result: null,
        message: err?.message || 'Failed to get top customers',
      });
    }
  },
};

module.exports = dashboardController;

export {};