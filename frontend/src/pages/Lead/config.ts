export const fields = {
  firstName: {
    type: 'string',
    required: true,
  },
  lastName: {
    type: 'string',
    required: true,
  },
  email: {
    type: 'email',
  },
  phone: {
    type: 'phone',
  },
  company: {
    type: 'string',
  },
  jobTitle: {
    type: 'string',
  },
  address: {
    type: 'string',
  },
  country: {
    type: 'country',
  },
  status: {
    type: 'select',
    options: [
      { value: 'new', label: 'new', color: 'blue' },
      { value: 'reached', label: 'reached', color: 'gold' },
      { value: 'interested', label: 'interested', color: 'green' },
      { value: 'not interested', label: 'not interested', color: 'default' },
    ],
    defaultValue: 'new',
    renderAsTag: true,
  },
  source: {
    type: 'string',
  },
  notes: {
    type: 'textarea',
  },
  created: {
    type: 'date',
    disableForForm: true,
  },
};
