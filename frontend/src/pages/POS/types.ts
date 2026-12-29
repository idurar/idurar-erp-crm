export interface ModifierOption {
  name: string;
  priceDelta?: number;
  isDefault?: boolean;
}

export interface ModifierGroup {
  name: string;
  required?: boolean;
  multiple?: boolean;
  min?: number;
  max?: number;
  options: ModifierOption[];
}

export interface PosProduct {
  _id: string;
  name: string;
  description?: string;
  price: number;
  sku?: string;
  image?: string;
  station?: 'kitchen' | 'barista' | 'counter';
  prepTime?: number;
  trackStock?: boolean;
  stockQuantity?: number;
  availableQuantity?: number;
  minStock?: number;
  allowBackorder?: boolean;
  modifierGroups?: ModifierGroup[];
}

export interface PosCategory {
  _id: string;
  name: string;
  color?: string;
  icon?: string;
  products: PosProduct[];
}

export interface PosConfig {
  currency?: string;
  taxRate?: number;
  serviceChargeRate?: number;
  receiptFooter?: string;
  enableTips?: boolean;
  tipPercentages?: number[];
  requireCustomer?: boolean;
  printReceipt?: boolean;
  cashDrawerCode?: string;
}

export interface PosEntity {
  _id: string;
  name: string;
  type: 'coffee_shop' | 'pizza' | 'restaurant' | 'retail' | 'custom';
  config?: PosConfig;
  categories?: Array<{ name: string; color?: string; icon?: string }>;
}

export interface PosTable {
  _id: string;
  name: string;
  number?: string;
  seats?: number;
  section?: string;
  status: 'available' | 'occupied' | 'reserved' | 'cleaning';
  currentOrder?: string | { _id: string; orderNumber?: number; total?: number };
  shape?: 'square' | 'round' | 'rectangle';
  x?: number;
  y?: number;
}

export interface PosShift {
  _id: string;
  posId: string;
  status: 'open' | 'closed';
  openedAt?: string;
  closedAt?: string;
  openingFloat?: number;
  closingCash?: number;
  expectedCash?: number;
  difference?: number;
  totalSales?: number;
  cashSales?: number;
  cardSales?: number;
  mobileSales?: number;
  otherSales?: number;
  tips?: number;
  discounts?: number;
  orders?: number;
  notes?: string;
  openedBy?: { name?: string } | string;
  closedBy?: { name?: string } | string;
}

export interface PosOrderItemModifier {
  group?: string;
  option?: string;
  priceDelta?: number;
}

export interface PosOrderItem {
  _id?: string;
  product?: string | { _id: string; name?: string };
  itemName: string;
  quantity: number;
  basePrice?: number;
  price: number;
  total: number;
  modifiers?: PosOrderItemModifier[];
  note?: string;
  station?: 'kitchen' | 'barista' | 'counter';
  prepStatus?: 'queued' | 'preparing' | 'ready' | 'served';
}

export interface PosOrder {
  _id: string;
  orderNumber?: number;
  orderType: 'dine_in' | 'takeaway' | 'delivery';
  table?: string | { _id: string; name?: string; number?: string };
  customer?: { _id?: string; name?: string; phone?: string };
  items: PosOrderItem[];
  subTotal?: number;
  taxRate?: number;
  taxTotal?: number;
  serviceCharge?: number;
  discount?: number;
  tip?: number;
  total?: number;
  currency?: string;
  payments?: Array<{ method?: string; amount?: number; ref?: string }>;
  paidTotal?: number;
  paymentStatus?: 'unpaid' | 'partially' | 'paid';
  status: 'open' | 'held' | 'preparing' | 'ready' | 'served' | 'completed' | 'cancelled';
  kitchenStatus?: 'pending' | 'in_progress' | 'ready' | 'served';
  invoice?: string | { _id: string; number?: number };
  notes?: string;
  created?: string;
}

export interface PosLoyalty {
  _id?: string;
  name?: string;
  phone?: string;
  stamps?: number;
  rewardThreshold?: number;
  rewardsAvailable?: number;
  totalOrders?: number;
  totalSpent?: number;
  favoriteItems?: string[];
}

export interface CartModifier {
  group: string;
  option: string;
  priceDelta: number;
}

export interface CartItem {
  key: string;
  product: PosProduct;
  quantity: number;
  modifiers: CartModifier[];
  note?: string;
  unitPrice: number;
}

export interface PosMenuResponse {
  pos: PosEntity;
  menu: PosCategory[];
  tables: PosTable[];
  openShift: PosShift | null;
}

export type MediaKind = 'desktop' | 'tablet' | 'mobile';

export interface SalePaymentLine {
  method: 'cash' | 'card' | 'mobile' | 'other';
  amount: number;
  ref?: string;
}

export interface SalePayload {
  orderType: 'dine_in' | 'takeaway' | 'delivery';
  tableId?: string;
  orderId?: string;
  customer?: string;
  customerName?: string;
  customerPhone?: string;
  items?: Array<{
    productId: string;
    quantity: number;
    modifiers?: CartModifier[];
    note?: string;
  }>;
  paymentMethod?: string;
  payments?: SalePaymentLine[];
  cashTendered?: number;
  tip?: number;
  discount?: number;
  serviceChargeRate?: number;
  notes?: string;
}

export interface PosAnalytics {
  orderCount: number;
  totalSales: number;
  totalTips: number;
  totalDiscounts: number;
  averageTicket: number;
  byPayment: Record<string, number>;
  byOrderType: Record<string, number>;
  hourly: Array<{ hour: number; orders: number }>;
  topItems: Array<{ name: string; quantity: number; revenue: number }>;
}
