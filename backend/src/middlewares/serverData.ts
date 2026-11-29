const mongoose = require('mongoose');
module.exports.getData = ({ model }: { model: string }) => {
  const Model = mongoose.model(model);
  const result = Model.find({ removed: false, enabled: true });
  return result;
};

module.exports.getOne = ({ model, id }: { model: string; id: string }) => {
  const Model = mongoose.model(model);
  const result = Model.findOne({ _id: id, removed: false });
  return result;
};

export {};
