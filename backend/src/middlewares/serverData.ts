const mongoose = require('mongoose');
module.exports.getData = ({ model }: any) => {
  const Model = mongoose.model(model);
  const result = Model.find({ removed: false, enabled: true });
  return result;
};

module.exports.getOne = ({ model, id }: any) => {
  const Model = mongoose.model(model);
  const result = Model.findOne({ _id: id, removed: false });
  return result;
};

export {};
