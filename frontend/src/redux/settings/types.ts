export const RESET_STATE = 'SETTINGS_RESET_STATE';

export const REQUEST_LOADING = 'SETTINGS_REQUEST_LOADING';
export const REQUEST_SUCCESS = 'SETTINGS_REQUEST_SUCCESS';
export const REQUEST_FAILED = 'SETTINGS_REQUEST_FAILED';
export const UPDATE_CURRENCY = 'SETTINGS_UPDATE_CURRENCY';

export type SettingsCategory = Record<string, unknown>;
export type SettingsResult = {
  app_settings?: SettingsCategory;
  money_format_settings?: SettingsCategory;
  finance_settings?: SettingsCategory;
  crm_settings?: SettingsCategory;
  company_settings?: SettingsCategory;
  [key: string]: SettingsCategory | undefined;
};
export type SettingsState = {
  result: SettingsResult;
  isLoading: boolean;
  isSuccess: boolean;
};
