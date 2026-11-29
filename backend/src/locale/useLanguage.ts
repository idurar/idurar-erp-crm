const { readBySettingKey } = require('@/middlewares/settings');

const getLabel = (lang: Record<string, string>, key: string): string => {
  try {
    const lowerCaseKey = key
      .toLowerCase()
      .replace(/[^a-zA-Z0-9]/g, '_')
      .replace(/ /g, '_');

    if (lang[lowerCaseKey]) return lang[lowerCaseKey];
    else {
      const remove_underscore_fromKey = lowerCaseKey.replace(/_/g, ' ').split(' ');

      const conversionOfAllFirstCharacterofEachWord = remove_underscore_fromKey.map(
        (word: string) => word[0].toUpperCase() + word.substring(1)
      );

      const label = conversionOfAllFirstCharacterofEachWord.join(' ');

      return label;
    }
  } catch (error: any) {
    return 'No translate Found';
  }
};

const useSelector = () => {
  const path = require('path');
  const defaultfilePath = path.join(__dirname, 'translation/en_us');

  const langFile = require(defaultfilePath);
  return langFile;
};

const useLanguage = ({ selectedLang }: { selectedLang?: string }): ((value: string) => string) => {
  const lang = useSelector();
  const translate = (value: string): string => {
    const text = getLabel(lang, value);
    return text;
  };
  return translate;
};

module.exports = useLanguage;

export {};
