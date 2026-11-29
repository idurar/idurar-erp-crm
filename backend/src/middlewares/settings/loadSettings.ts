const listAllSettings = require('./listAllSettings');

const loadSettings = async () => {
  const allSettings: Record<string, unknown> = {};
  const datas = (await listAllSettings()) as Array<{ settingKey: string; settingValue: unknown }>;
  datas.forEach(({ settingKey, settingValue }) => {
    allSettings[settingKey] = settingValue;
  });
  return allSettings;
};

module.exports = loadSettings;

export {};
