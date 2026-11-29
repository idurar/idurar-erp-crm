const schema = require('./schemaValidate');

module.exports = async (Model: any, req: any, res: any) => {
  const { error, value } = schema.validate(req.body);
  if (error) {
    return res.status(400).json({
      success: false,
      result: null,
      message: error.details[0]?.message,
    });
  }

  const result = await new Model({
    ...value,
    removed: false,
    createdBy: req.admin._id,
  }).save();

  return res.status(200).json({
    success: true,
    result,
    message: 'Lead created successfully',
  });
};

export {};
