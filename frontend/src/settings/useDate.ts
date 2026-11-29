import { useSelector } from 'react-redux';
import type { RootState } from '@/redux/store';
import { selectAppSettings } from '@/redux/settings/selectors';

type AppSettings = Record<string, unknown> | undefined;

const useDate = () => {
  const app_settings = useSelector<RootState, AppSettings>(selectAppSettings);
  const dateFormat = (app_settings?.idurar_app_date_format as string) ?? 'DD/MM/YYYY';
  return {
    dateFormat,
  };
};

export default useDate;
