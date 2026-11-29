const mongoose = require('mongoose');

const Model = mongoose.model('Setting');

const listBySettingKey = async ({ settingKeyArray = [] }) => {
  try {
    // Find document by id

    const settingsToShow: { $or: Array<Record<string, unknown>> } = { $or: [] };

    if (settingKeyArray.length === 0) {
      return [];
    }

    for (const settingKey of settingKeyArray) {
      settingsToShow.$or.push({ settingKey });
    }
    let results = await Model.find({ ...settingsToShow }).where('removed', false);

    // If no results found, return document not found
    if (results.length >= 1) {
      return results;
    } else {
      return [];
    }
  } catch {
    return [];
  }
};

module.exports = listBySettingKey;

export {};
