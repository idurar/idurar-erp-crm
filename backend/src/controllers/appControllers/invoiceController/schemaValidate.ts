const Joi = require('joi');
const schema = Joi.object({
  client: Joi.alternatives().try(Joi.string(), Joi.object()).optional(),
  // number/year are generated server-side (atomic counter); client must not supply them
  number: Joi.number().optional(),
  year: Joi.number().optional(),
  status: Joi.string().required(),
  notes: Joi.string().allow(''),
  currency: Joi.string().optional(),
  discount: Joi.number().optional(),
  // date/expiredDate default server-side when not provided
  expiredDate: Joi.date().optional(),
  date: Joi.date().optional(),
  // array cannot be empty
  items: Joi.array()
    .items(
      Joi.object({
        _id: Joi.string().allow('').optional(),
        product: Joi.alternatives().try(Joi.string(), Joi.object()).allow(null, ''),
        itemName: Joi.string().required(),
        description: Joi.string().allow(''),
        quantity: Joi.number().required(),
        price: Joi.number().required(),
        // total is computed server-side; client may omit it
        total: Joi.number().optional(),
      }).required()
    )
    .required(),
  taxRate: Joi.alternatives().try(Joi.number(), Joi.string()).required(),
});

module.exports = schema;

export {};
