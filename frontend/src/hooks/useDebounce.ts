import React from 'react';
import useTimeoutFn from './useTimeoutFn';

export default function useDebounce<T extends (...args: any[]) => any>(
  fn: T,
  ms = 300,
  deps: React.DependencyList = [],
) {
  const [isReady, cancel, reset] = useTimeoutFn(fn, ms);

  // keep simple: return tuple
  return [isReady, cancel, reset] as const;
}