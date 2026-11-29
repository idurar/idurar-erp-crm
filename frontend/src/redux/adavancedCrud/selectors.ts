import { createSelector } from 'reselect';

const selectAdavancedCrud = (state: any) => state.adavancedCrud;

export const selectCurrentItem = createSelector(
  [selectAdavancedCrud],
  (adavancedCrud: any) => adavancedCrud.current
);

export const selectListItems = createSelector(
  [selectAdavancedCrud],
  (adavancedCrud: any) => adavancedCrud.list
);
export const selectItemById = (itemId: any) =>
  createSelector(selectListItems, (list: any) => list.result.items.find((item: any) => item._id === itemId));

export const selectCreatedItem = createSelector(
  [selectAdavancedCrud],
  (adavancedCrud: any) => adavancedCrud.create
);

export const selectUpdatedItem = createSelector(
  [selectAdavancedCrud],
  (adavancedCrud: any) => adavancedCrud.update
);

export const selectReadItem = createSelector(
  [selectAdavancedCrud],
  (adavancedCrud: any) => adavancedCrud.read
);

export const selectDeletedItem = createSelector(
  [selectAdavancedCrud],
  (adavancedCrud: any) => adavancedCrud.delete
);

export const selectSearchedItems = createSelector(
  [selectAdavancedCrud],
  (adavancedCrud: any) => adavancedCrud.search
);
export const selectMailItem = createSelector(
  [selectAdavancedCrud],
  (adavancedCrud: any) => adavancedCrud.mail
);
