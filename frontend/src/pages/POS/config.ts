export const fields = {
  name: {
    type: 'string',
    required: true,
  },
  type: {
    type: 'select',
    required: true,
    options: [
      { value: 'coffee_shop', label: 'Coffee Shop' },
      { value: 'pizza', label: 'Pizza Restaurant' },
      { value: 'restaurant', label: 'Restaurant' },
      { value: 'retail', label: 'Retail Store' },
      { value: 'custom', label: 'Custom' },
    ],
  },
  config: {
    type: 'object',
    fields: {
      currency: { type: 'string', default: 'USD' },
      taxRate: { type: 'number', label: 'Tax Rate (%)', default: 0 },
      serviceChargeRate: { type: 'number', label: 'Service Charge (%)', default: 0 },
      receiptFooter: { type: 'textarea' },
      enableTips: { type: 'boolean', default: true },
      tipPercentages: { type: 'array', fields: { type: 'number' }, default: [10, 15, 20] },
      requireCustomer: { type: 'boolean', default: false },
      printReceipt: { type: 'boolean', default: true },
      cashDrawerCode: { type: 'string' },
    },
  },
  categories: {
    type: 'array',
    fields: {
      name: { type: 'string', required: true },
      color: { type: 'string', default: '#52008c' },
      icon: { type: 'string' },
      sortOrder: { type: 'number', default: 0 },
    },
  },
  enabled: {
    type: 'boolean',
  },
  created: {
    type: 'date',
    disableForForm: true,
  },
};