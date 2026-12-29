export const fields = {
  number: {
    type: 'number',
    label: 'Order Number',
    disableForForm: true,
  },
  year: {
    type: 'number',
    disableForForm: true,
  },
  date: {
    type: 'date',
    required: true,
  },
  expiredDate: {
    type: 'date',
    required: true,
    label: 'Expected Delivery',
  },
  client: {
    type: 'search',
    entity: 'client',
    displayLabels: ['name', 'email'],
    searchFields: 'name,email',
    outputValue: '_id',
    dataIndex: ['client', 'name'],
    required: true,
  },
  items: {
    type: 'array',
    fields: {
      product: {
        type: 'search',
        entity: 'product',
        displayLabels: ['name', 'sku'],
        searchFields: 'name,sku',
        outputValue: '_id',
        dataIndex: ['product', 'name'],
        required: true,
      },
      itemName: {
        type: 'string',
        required: true,
      },
      description: {
        type: 'textarea',
      },
      quantity: {
        type: 'number',
        required: true,
        default: 1,
      },
      price: {
        type: 'currency',
        required: true,
      },
      total: {
        type: 'currency',
        disableForForm: true,
      },
    },
  },
  taxRate: {
    type: 'number',
    label: 'Tax Rate (%)',
    default: 0,
  },
  subTotal: {
    type: 'currency',
    disableForForm: true,
  },
  taxTotal: {
    type: 'currency',
    disableForForm: true,
  },
  total: {
    type: 'currency',
    disableForForm: true,
  },
  currency: {
    type: 'string',
    default: 'NA',
    disableForForm: true,
  },
  discount: {
    type: 'currency',
    default: 0,
  },
  status: {
    type: 'select',
    required: true,
    options: [
      { value: 'draft', label: 'Draft', color: 'default' },
      { value: 'pending', label: 'Pending', color: 'blue' },
      { value: 'confirmed', label: 'Confirmed', color: 'purple' },
      { value: 'shipped', label: 'Shipped', color: 'orange' },
      { value: 'delivered', label: 'Delivered', color: 'green' },
      { value: 'cancelled', label: 'Cancelled', color: 'red' },
      { value: 'invoiced', label: 'Invoiced', color: 'cyan' },
    ],
    renderAsTag: true,
    default: 'draft',
  },
  notes: {
    type: 'textarea',
  },
  created: {
    type: 'date',
    disableForForm: true,
  },
};