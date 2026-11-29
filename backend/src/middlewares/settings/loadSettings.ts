const listAllSettings = require('./listAllSettings');

const loadSettings = async () => {
  const allSettings: Record<string, any> = {};
  const datas = await listAllSettings();
  datas.forEach(({ settingKey, settingValue }: any) => {
    allSettings[settingKey] = settingValue;
  });
  return allSettings;
};

module.exports = loadSettings;

export {};
