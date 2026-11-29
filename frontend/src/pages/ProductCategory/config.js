export const fields = {
  name: {
    type: 'string',
    required: true,
  },
  description: {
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
