import { createSelector } from 'reselect';

export const selectSettings = (state: any) => state.settings;

export const selectCurrentSettings = createSelector(
  [selectSettings],
  (settings: any) => settings.result
);

export const selectMoneyFormat = createSelector(
  [selectCurrentSettings],
  (settings: any) => settings.money_format_settings
);

export const selectAppSettings = createSelector(
  [selectCurrentSettings],
  (settings: any) => settings.app_settings
);

export const selectFinanceSettings = createSelector(
  [selectCurrentSettings],
  (settings: any) => settings.finance_settings
);

export const selectCrmSettings = createSelector(
  [selectCurrentSettings],
  (settings: any) => settings.crm_settings
);

export const selectCompanySettings = createSelector(
  [selectCurrentSettings],
  (settings: any) => settings.company_settings
);
