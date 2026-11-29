export const fields = {
  product: {
    type: 'search',
    entity: 'product',
    displayLabels: ['name', 'sku'],
    searchFields: 'name,sku',
    outputValue: '_id',
    dataIndex: ['product', 'name'],
  },
  type: {
    type: 'select',
    required: true,
    options: [
      { value: 'in', label: 'Stock In', color: 'green' },
      { value: 'out', label: 'Stock Out', color: 'red' },
      { value: 'adjustment', label: 'Adjustment', color: 'blue' },
    ],
    renderAsTag: true,
  },
  quantity: {
    type: 'number',
    required: true,
  },
  reference: {
    type: 'string',
  },
  referenceModel: {
    type: 'string',
  },
  notes: {
    type: 'textarea',
  },
  enabled: {
    type: 'boolean',
  },
  created: {
    type: 'date',
    disableForForm: true,
  },
};
