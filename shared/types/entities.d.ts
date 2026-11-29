import type { InvoiceStatus, PaymentStatus, Recurring, QuoteStatus, LeadStatus } from './enums';

/** Plain data shapes we own; framework documents remain `any` at the boundary. */
export interface BaseEntity {
  _id: string;
  removed?: boolean;
  enabled?: boolean;
  created?: string;
  updated?: string;
  createdBy?: string | AdminRef;
}

export interface AdminRef {
  _id: string;
  email?: string;
  name?: string;
  photo?: string;
}

export interface Client extends BaseEntity {
  name: string;
  phone?: string;
  country?: string;
  address?: string;
  email?: string;
  assigned?: string | AdminRef;
}

export interface InvoiceItem {
  product?: string | Product;
  productSnapshot?: { name?: string; price?: number };
  itemName?: string;
  description?: string;
  quantity?: number;
  price?: number;
  total?: number;
}

export interface Invoice extends BaseEntity {
  number?: number;
  year?: number;
  content?: string;
  recurring?: Recurring;
  date?: string;
  expiredDate?: string;
  client?: string | Client;
  items?: InvoiceItem[];
  taxRate?: number;
  subTotal?: number;
  taxTotal?: number;
  total?: number;
  currency?: string;
  credit?: number;
  discount?: number;
  payment?: string[] | any[];
  paymentStatus?: PaymentStatus;
  isOverdue?: boolean;
  approved?: boolean;
  notes?: string;
  status?: InvoiceStatus;
  pdf?: string;
}

export interface Payment extends BaseEntity {
  number?: number;
  client?: string | Client;
  invoice?: string | Invoice;
  date?: string;
  amount?: number;
  currency?: string;
  ref?: string;
  description?: string;
}

export interface Product extends BaseEntity {
  name?: string;
  sku?: string;
  description?: string;
  category?: string | ProductCategory;
  price?: number;
  costPrice?: number;
  stockQuantity?: number;
  reservedQuantity?: number;
  availableQuantity?: number;
  minStock?: number;
  unit?: string;
  taxRate?: number;
  trackStock?: boolean;
  allowBackorder?: boolean;
}

export interface ProductCategory extends BaseEntity {
  name?: string;
  description?: string;
}

export interface InventoryStock extends BaseEntity {
  product?: string | Product;
  type?: 'in' | 'out' | 'adjustment';
  quantity?: number;
  unitCost?: number;
  costTotal?: number;
  reference?: string;
  referenceModel?: string;
  notes?: string;
}

export interface PaymentMode extends BaseEntity {
  name?: string;
  description?: string;
  ref?: string;
  isDefault?: boolean;
}

export interface Taxes extends BaseEntity {
  taxName?: string;
  taxValue?: number;
  isDefault?: boolean;
}

export interface Lead extends BaseEntity {
  firstName?: string;
  lastName?: string;
  email?: string;
  phone?: string;
  company?: string;
  jobTitle?: string;
  address?: string;
  country?: string;
  status?: LeadStatus;
  notes?: string;
  source?: string;
}

export interface Quote extends BaseEntity {
  number?: number;
  year?: number;
  content?: string;
  date?: string;
  expiredDate?: string;
  client?: string | Client;
  items?: InvoiceItem[];
  taxRate?: number;
  subTotal?: number;
  taxTotal?: number;
  total?: number;
  currency?: string;
  discount?: number;
  status?: QuoteStatus;
  pdf?: string;
  notes?: string;
}

export interface Admin extends AdminRef {
  surname?: string;
  role?: 'owner';
  removed?: boolean;
  enabled?: boolean;
  created?: string;
}

export interface Setting extends BaseEntity {
  settingCategory?: string;
  settingKey?: string;
  settingValue?: any;
  valueType?: string;
  isPrivate?: boolean;
  isCoreSetting?: boolean;
}
