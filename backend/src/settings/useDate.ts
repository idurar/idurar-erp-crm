import type { AppSettings } from '@shared/settings';

const useDate = ({ settings }: { settings: AppSettings }): { dateFormat: string | undefined } => {
  const { idurar_app_date_format } = settings;

  const dateFormat = idurar_app_date_format;

  return {
    dateFormat,
  };
};

module.exports = useDate;

export {};
