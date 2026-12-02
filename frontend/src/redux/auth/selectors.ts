import { createSelector } from 'reselect';
const authSelect = (state: any) => state.auth;

export const selectAuth = (state: any) => state.auth;
export const selectCurrentAdmin = createSelector([selectAuth], (auth: any) => auth.current);

export const isLoggedIn = createSelector([selectAuth], (auth: any) => auth.isLoggedIn);
