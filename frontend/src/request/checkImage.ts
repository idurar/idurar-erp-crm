import axios from 'axios';
import { BASE_URL } from '@/config/serverApiConfig';
export default async function checkImage(path: any) {
  const result = await axios
    .get(path, {
      headers: {
        'Access-Control-Allow-Origin': BASE_URL,
      },
    })
    .then((response: any) => {
      if (response.status === 200) return true;
      else return false;
    })
    .catch(() => {
      return false;
    });

  return result;
}
