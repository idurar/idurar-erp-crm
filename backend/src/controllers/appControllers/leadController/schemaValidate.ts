const Joi = require('joi');

const schema = Joi.object({
  firstName: Joi.string().required(),
  lastName: Joi.string().required(),
  email: Joi.string().allow(''),
  phone: Joi.string().allow(''),
  company: Joi.string().allow(''),
  jobTitle: Joi.string().allow(''),
  address: Joi.string().allow(''),
  country: Joi.string().allow(''),
  status: Joi.string().valid('new', 'reached', 'interested', 'not interested'),
  notes: Joi.string().allow(''),
  source: Joi.string().allow(''),
  enabled: Joi.boolean(),
});

module.exports = schema;

export {};
