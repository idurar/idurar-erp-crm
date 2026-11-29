const useAppSettings = () => {
  let settings: Record<string, string> = {};
  settings['idurar_app_email'] = 'noreply@idurarapp.com';
  settings['idurar_base_url'] = 'https://cloud.idurarapp.com';
  return settings;
};

module.exports = useAppSettings;

export {};
