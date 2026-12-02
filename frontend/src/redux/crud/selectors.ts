import { createSelector } from 'reselect';

const selectCrud = (state: any) => state.crud;

export const selectCurrentItem = createSelector([selectCrud], (crud: any) => crud.current);

export const selectListItems = createSelector([selectCrud], (crud: any) => crud.list);
export const selectItemById = (itemId: any) =>
  createSelector(selectListItems, (list: any) => list.result.items.find((item: any) => item._id === itemId));

export const selectCreatedItem = createSelector([selectCrud], (crud: any) => crud.create);

export const selectUpdatedItem = createSelector([selectCrud], (crud: any) => crud.update);

export const selectReadItem = createSelector([selectCrud], (crud: any) => crud.read);

export const selectDeletedItem = createSelector([selectCrud], (crud: any) => crud.delete);

export const selectSearchedItems = createSelector([selectCrud], (crud: any) => crud.search);
