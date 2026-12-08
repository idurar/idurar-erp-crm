const Joi = require('joi');

const itemSchema = Joi.object({
  product: Joi.object({
    _id: Joi.string().required(),
    name: Joi.string(),
  }).optional().allow(null),
  itemName: Joi.string().required(),
  description: Joi.string().allow(''),
  quantity: Joi.number().min(1).default(1),
  price: Joi.number().min(0).default(0),
});

const schema = Joi.object({
  number: Joi.number(),
  year: Joi.number(),
  date: Joi.date().required(),
  expiredDate: Joi.date().required(),
  client: Joi.string().optional(),
  items: Joi.array().items(itemSchema).min(1).required(),
  taxRate: Joi.number().default(0),
  discount: Joi.number().default(0),
  currency: Joi.string().default('NA'),
  status: Joi.string().valid('draft', 'pending', 'confirmed', 'shipped', 'delivered', 'cancelled', 'invoiced').default('draft'),
  notes: Joi.string().allow(''),
});

module.exports = schema;