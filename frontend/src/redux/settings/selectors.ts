import { createSelector } from 'reselect';
import type { RootState } from '@/redux/store';

import type { SettingsResult, SettingsCategory } from './types';

export const selectSettings = (state: RootState) => state.settings;

export const selectCurrentSettings = createSelector(
  [selectSettings],
  (settings) => settings.result
);

export const selectMoneyFormat = createSelector(
  [selectCurrentSettings],
  (settings: SettingsResult) => settings.money_format_settings
);

export const selectAppSettings = createSelector(
  [selectCurrentSettings],
  (settings: SettingsResult) => settings.app_settings
);

export const selectFinanceSettings = createSelector(
  [selectCurrentSettings],
  (settings: SettingsResult) => settings.finance_settings
);

export const selectCrmSettings = createSelector(
  [selectCurrentSettings],
  (settings: SettingsResult) => settings.crm_settings
);

export const selectCompanySettings = createSelector(
  [selectCurrentSettings],
  (settings: SettingsResult) => settings.company_settings
);
