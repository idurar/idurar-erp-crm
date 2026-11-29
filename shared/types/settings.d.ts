import type { SettingGroup } from './enums';

export type SettingValue = string | number | boolean | null | any[] | Record<string, any>;

export interface MoneyFormatSettings {
  default_currency_code?: string;
  currency_name?: string;
  currency_symbol?: string;
  currency_position?: string;
  decimal_sep?: string;
  thousand_sep?: string;
  cent_precision?: number;
  zero_format?: boolean;
}

export interface AppSettings {
  idurar_app_date_format?: string;
  idurar_app_language?: string;
  idurar_app_country?: string | null;
  idurar_app_timezone?: string | null;
  idurar_app_email?: string | null;
  idurar_app_company_email?: string | null;
  [key: string]: SettingValue;
}

export interface CompanySettings {
  company_name?: string;
  company_logo?: string;
  company_icon?: string;
  company_address?: string;
  company_state?: string;
  company_country?: string;
  company_email?: string;
  [key: string]: SettingValue;
}

export interface FinanceSettings {
  last_invoice_number?: number;
  last_quote_number?: number;
  last_offer_number?: number;
  last_payment_number?: number;
  invoice_prefix?: string;
  quote_prefix?: string;
  offer_prefix?: string;
  [key: string]: SettingValue;
}

export interface SettingsState {
  app_settings?: AppSettings;
  company_settings?: CompanySettings;
  money_format_settings?: MoneyFormatSettings;
  finance_settings?: FinanceSettings;
  [key: string]: any;
}

export interface SettingGroupKey {
  settingCategory: SettingGroup;
  settingKey: string;
  settingValue: SettingValue;
}
