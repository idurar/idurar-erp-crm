import { createSelector } from 'reselect';

const selectErp = (state: any) => state.erp;

export const selectCurrentItem = createSelector([selectErp], (erp: any) => erp.current);

export const selectListItems = createSelector([selectErp], (erp: any) => erp.list);
export const selectItemById = (itemId: any) =>
  createSelector(selectListItems, (list: any) => list.result.items.find((item: any) => item._id === itemId));

export const selectCreatedItem = createSelector([selectErp], (erp: any) => erp.create);

export const selectUpdatedItem = createSelector([selectErp], (erp: any) => erp.update);

export const selectRecordPaymentItem = createSelector([selectErp], (erp: any) => erp.recordPayment);

export const selectReadItem = createSelector([selectErp], (erp: any) => erp.read);

export const selectDeletedItem = createSelector([selectErp], (erp: any) => erp.delete);

export const selectSearchedItems = createSelector([selectErp], (erp: any) => erp.search);
export const selectMailItem = createSelector([selectErp], (erp: any) => erp.mail);
