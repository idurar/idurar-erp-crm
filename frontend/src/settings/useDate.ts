import { useSelector } from 'react-redux';
import { selectAppSettings } from '@/redux/settings/selectors';

const useDate = () => {
  const app_settings: any = useSelector(selectAppSettings);
  const dateFormat = app_settings?.idurar_app_date_format ?? 'DD/MM/YYYY';
  return {
    dateFormat,
  };
};

export default useDate;
