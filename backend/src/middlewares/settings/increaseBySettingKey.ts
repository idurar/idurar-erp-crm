const mongoose = require('mongoose');

const Model = mongoose.model('Setting');

/**
 * Atomically increment a numeric setting by 1 and return the new value.
 *
 * `settingValue` is stored as `Mixed` and is frequently seeded as a string,
 * so we coerce it to a number before incrementing. The update runs as a
 * single aggregation pipeline (`$set` + `$add`), which is atomic on MongoDB,
 * so concurrent callers never receive the same number (eliminates duplicate
 * document numbers such as invoice / sales-order numbers).
 *
 * @returns the incremented number, or null if the setting does not exist
 */
const increaseBySettingKey = async ({ settingKey }: { settingKey: string }) => {
  try {
    if (!settingKey) {
      return null;
    }

    const result = await Model.findOneAndUpdate(
      { settingKey },
      [
        {
          $set: {
            settingValue: {
              $add: [{ $toInt: { $ifNull: ['$settingValue', 0] } }, 1],
            },
          },
        },
      ],
      {
        new: true, // return the updated document
        runValidators: true,
      }
    ).exec();

    if (!result) {
      return null;
    }

    const value = Number(result?.settingValue);
    return Number.isFinite(value) ? value : null;
  } catch {
    return null;
  }
};

module.exports = increaseBySettingKey;

export {};
