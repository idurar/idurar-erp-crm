import { useEffect } from 'react';
import useTimeoutFn from './useTimeoutFn';

export default function useDebounce(fn: any, ms: any = 0, deps: any = []) {
  const [isReady, cancel, reset]: any = useTimeoutFn(fn, ms);

  useEffect(reset, deps);

  return [isReady, cancel];
}
