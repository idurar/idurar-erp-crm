import type { CartItem, CartModifier } from './types';

export function formatMoney(amount: number, currency = 'USD'): string {
  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: currency || 'USD',
    }).format(Number(amount) || 0);
  } catch {
    return `${(Number(amount) || 0).toFixed(2)} ${currency}`;
  }
}

export function round2(value: number): number {
  return Math.round((Number(value) + Number.EPSILON) * 100) / 100;
}

export function modifiersTotal(modifiers: CartModifier[]): number {
  return modifiers.reduce((sum, modifier) => sum + (Number(modifier.priceDelta) || 0), 0);
}

export function modifierKey(modifiers: CartModifier[]): string {
  return modifiers
    .map((m) => `${m.group}:${m.option}`)
    .sort()
    .join('|');
}

export function sameModifiers(a: CartModifier[], b: CartModifier[]): boolean {
  return modifierKey(a) === modifierKey(b);
}

export function cartSubtotal(cart: CartItem[]): number {
  return round2(cart.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0));
}

export function cartCount(cart: CartItem[]): number {
  return cart.reduce((sum, item) => sum + item.quantity, 0);
}

export interface CartTotals {
  subTotal: number;
  tax: number;
  serviceCharge: number;
  discount: number;
  tip: number;
  total: number;
}

export function computeTotals(
  cart: CartItem[],
  options: { taxRate?: number; serviceChargeRate?: number; discount?: number; tip?: number }
): CartTotals {
  const subTotal = cartSubtotal(cart);
  const taxRate = Number(options.taxRate) || 0;
  const serviceRate = Number(options.serviceChargeRate) || 0;
  const tax = round2((subTotal * taxRate) / 100);
  const serviceCharge = round2((subTotal * serviceRate) / 100);
  const discount = Math.min(Number(options.discount) || 0, subTotal);
  const tip = Number(options.tip) || 0;
  const total = Math.max(0, round2(subTotal + tax + serviceCharge - discount + tip));
  return { subTotal, tax, serviceCharge, discount, tip, total };
}

export function modifierSummary(item: CartItem): string {
  return item.modifiers.map((m) => `${m.group}: ${m.option}`).join(' · ');
}

export function orderTypeLabel(type: string): string {
  switch (type) {
    case 'dine_in':
      return 'Dine-in';
    case 'takeaway':
      return 'Takeaway';
    case 'delivery':
      return 'Delivery';
    default:
      return type;
  }
}
