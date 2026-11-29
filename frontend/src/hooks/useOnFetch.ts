import { useCallback, useState } from 'react';

export default function useOnFetch() {
  const [result, setResult] = useState<unknown>(null);
  const [isSuccess, setIsSuccess] = useState<boolean>(false);
  const [isLoading, setIsLoading] = useState<boolean>(false);

  const onFetch = useCallback(async (callback: () => Promise<unknown>) => {
    setIsLoading(true);
    setIsSuccess(false);
    try {
      const res = await callback();
      setResult(res);
      setIsSuccess(true);
    } catch (e) {
      setResult(e);
      setIsSuccess(false);
    } finally {
      setIsLoading(false);
    }
  }, []);

  return { result, isSuccess, isLoading, onFetch };
}