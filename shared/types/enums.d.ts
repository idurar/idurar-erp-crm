/** Literal unions copied from the backend schemas/settings in this snapshot. */
export type InvoiceStatus = 'draft' | 'pending' | 'sent' | 'refunded' | 'cancelled' | 'on hold';
export type PaymentStatus = 'unpaid' | 'paid' | 'partially';
export type Recurring = 'daily' | 'weekly' | 'monthly' | 'annually' | 'quarter';
export type QuoteStatus =
  | 'draft'
  | 'pending'
  | 'sent'
  | 'negotiation'
  | 'accepted'
  | 'declined'
  | 'cancelled';
export type LeadStatus = 'new' | 'reached' | 'interested' | 'not interested';
export type InventoryMovementType = 'in' | 'out' | 'adjustment';
export type SettingGroup =
  | 'app_settings'
  | 'company_settings'
  | 'money_format_settings'
  | 'finance_settings'
  | 'invoice_settings'
  | 'client_settings'
  | 'quote_settings';

export type AppEntity =
  | 'client'
  | 'invoice'
  | 'payment'
  | 'paymentmode'
  | 'taxes'
  | 'product'
  | 'productcategory'
  | 'inventorystock'
  | 'lead'
  | 'quote'
  | 'setting'
  | 'admin';
