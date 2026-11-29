import { useEffect, useState } from 'react';

function useFetchData(fetchFunction: any) {
  const [data, setData]: any = useState(null);
  const [isLoading, setLoading]: any = useState(true);
  const [isSuccess, setSuccess]: any = useState(false);
  const [error, setError]: any = useState(null);

  useEffect(() => {
    async function fetchData() {
      try {
        const data = await fetchFunction();
        setData(data.result);
        setSuccess(true);
      } catch (error) {
        setError(error);
      } finally {
        setLoading(false);
      }
    }

    fetchData();
  }, [isLoading]);

  return { data, isLoading, isSuccess, error };
}

export default function useFetch(fetchFunction: any) {
  const { data, isLoading, isSuccess, error } = useFetchData(fetchFunction);

  return { result: data, isLoading, isSuccess, error };
}
