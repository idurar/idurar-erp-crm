import { describe, expect, it } from 'vitest';

import erpReducer from '../src/redux/erp/reducer';
import * as actionTypes from '../src/redux/erp/types';

const reduce = (actions: any[], state?: any) =>
  actions.reduce((acc: any, action: any) => erpReducer(acc, action), state);

const selectForDelete = (payload: any) => ({
  type: actionTypes.CURRENT_ACTION,
  keyState: 'delete',
  payload,
});

describe('erp reducer CURRENT_ACTION', () => {
  it('clears the success flag of the previous delete when another item is selected', () => {
    const afterFirstDelete = reduce([
      selectForDelete({ _id: 'a' }),
      { type: actionTypes.REQUEST_LOADING, keyState: 'delete', payload: null },
      { type: actionTypes.REQUEST_SUCCESS, keyState: 'delete', payload: { _id: 'a' } },
    ]);
    expect(afterFirstDelete.delete.isSuccess).toBe(true);

    const state = reduce([selectForDelete({ _id: 'b' })], afterFirstDelete);

    expect(state.delete).toEqual({
      result: null,
      current: { _id: 'b' },
      isLoading: false,
      isSuccess: false,
    });
  });

  it('only changes the targeted key', () => {
    const before = reduce([
      {
        type: actionTypes.REQUEST_SUCCESS,
        keyState: 'list',
        payload: { items: [{ _id: 'a' }], pagination: {} },
      },
      { type: actionTypes.CURRENT_ACTION, keyState: 'update', payload: { _id: 'a' } },
    ]);

    const after = reduce([selectForDelete({ _id: 'a' })], before);

    expect(before.update.current).toEqual({ _id: 'a' });
    expect(after).toEqual({ ...before, delete: after.delete });
  });
});
