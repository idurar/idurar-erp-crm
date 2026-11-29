import { useState } from 'react';

export default function useOnFetch() {
  const [result, setResult]: any = useState(null);
  const [isSuccess, setIsSuccess]: any = useState(false);
  const [isLoading, setIsLoading]: any = useState(false);

  let onFetch = async (callback: any) => {
    setIsLoading(true);

    const data = await callback;
    setResult(data.result);
    if (data.success === true) {
      setIsSuccess(true);
    } else {
      setIsSuccess(false);
    }
    setIsLoading(false);
  };

  return { onFetch, result, isSuccess, isLoading };
}
