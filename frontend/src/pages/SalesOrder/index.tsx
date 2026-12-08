import CrudModule from '@/modules/CrudModule/CrudModule';
import DynamicForm from '@/forms/DynamicForm';
import { fields } from './config';

import useLanguage from '@/locale/useLanguage';

export default function SalesOrder() {
  const translate = useLanguage();
  const entity = 'salesorder';
  const searchConfig = {
    displayLabels: ['number', 'client'],
    searchFields: 'number,client.name',
  };
  const deleteModalLabels = ['number', 'client'];

  const Labels = {
    PANEL_TITLE: translate('sales_order'),
    DATATABLE_TITLE: translate('sales_order_list'),
    ADD_NEW_ENTITY: translate('add_new_sales_order'),
    ENTITY_NAME: translate('sales_order'),
  };
  const configPage = {
    entity,
    ...Labels,
  };
  const config = {
    ...configPage,
    fields,
    searchConfig,
    deleteModalLabels,
  };
  return (
    <CrudModule
      createForm={<DynamicForm fields={fields} />}
      updateForm={<DynamicForm fields={fields} />}
      config={config}
    />
  );
}