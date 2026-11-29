const mongoose = require('mongoose');
const createCRUDController = require('@/controllers/middlewaresControllers/createCRUDController');

function modelController() {
  const Model = mongoose.model('ProductCategory');
  const methods = createCRUDController('ProductCategory');

  methods.create = async (req: any, res: any) => {
    const { name, description, enabled } = req.body;

    const result = await new Model({
      name,
      description,
      enabled: enabled !== undefined ? enabled : true,
      createdBy: req.admin._id,
      created: new Date(),
      updated: new Date(),
    }).save();

    return res.status(200).json({
      success: true,
      result,
      message: 'Product category created successfully',
    });
  };

  return methods;
}

module.exports = modelController();

export {};
