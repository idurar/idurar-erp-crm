import { useState } from 'react';

function useFetchData(fetchFunction: () => Promise<unknown>) {
  const [data, setData] = useState<unknown>(null);
  const [isLoading, setLoading] = useState<boolean>(true);
  const [isSuccess, setSuccess] = useState<boolean>(false);
  const [error, setError] = useState<unknown>(null);

  const fetchData = async () => {
    setLoading(true);
    try {
      const res = await fetchFunction();
      setData(res);
      setSuccess(true);
    } catch (e) {
      setError(e);
      setSuccess(false);
    } finally {
      setLoading(false);
    }
  };

  return { data, isLoading, isSuccess, error, fetchData };
}

export default function useFetch(fetchFunction: () => Promise<unknown>) {
  return useFetchData(fetchFunction);
}