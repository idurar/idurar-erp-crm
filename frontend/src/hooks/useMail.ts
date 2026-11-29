import { erp } from '@/redux/erp/actions';

import { useSelector, useDispatch } from 'react-redux';

import { selectMailItem } from '@/redux/erp/selectors';

export default function useMail({ entity }: any) {
  const { isLoading }: any = useSelector(selectMailItem);
  const dispatch: any = useDispatch();

  const send = (id: any) => {
    const jsonData = { id };
    dispatch(erp.mail({ entity, jsonData }));
  };

  return { send, isLoading };
}
