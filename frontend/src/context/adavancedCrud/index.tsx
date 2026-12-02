import { useMemo, useReducer, createContext, useContext } from 'react';
import { initialState, contextReducer } from './reducer';
import contextActions from './actions';
import contextSelectors from './selectors';

const AdavancedCrudContext = (createContext as any)();

function AdavancedCrudContextProvider({ children }: any) {
  const [state, dispatch]: any = useReducer(contextReducer, initialState);
  const value: any = useMemo(() => [state, dispatch], [state]);

  return <AdavancedCrudContext.Provider value={value}>{children}</AdavancedCrudContext.Provider>;
}

function useAdavancedCrudContext() {
  const context: any = useContext(AdavancedCrudContext);
  if (context === undefined) {
    throw new Error('useAdavancedCrudContext must be used within a AdavancedCrudContextProvider');
  }
  const [state, dispatch] = context;
  const adavancedCrudContextAction = contextActions(dispatch);
  const adavancedCrudContextSelector = contextSelectors(state);
  return { state, adavancedCrudContextAction, adavancedCrudContextSelector };
}

export { AdavancedCrudContextProvider, useAdavancedCrudContext };
