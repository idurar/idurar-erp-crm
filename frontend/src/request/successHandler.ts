import { notification } from 'antd';

import codeMessage from './codeMessage';

import { AxiosResponse } from 'axios';

const successHandler = (response: AxiosResponse | unknown, options: Record<string, unknown> = { notifyOnSuccess: false, notifyOnFailed: true }) => {
  const data = (response as { data?: any })?.data;
  const status = (response as { status?: number })?.status;
  if (data && data.success === true) {
    const message = data && data.message;
    const successText = message || codeMessage[status as number];

    if (options.notifyOnSuccess) {
      notification.config({
        duration: 2,
        maxCount: 2,
      });
      notification.success({
        message: `Request success`,
        description: successText,
      });
    }
  } else {
    const message = data && data.message;
    const errorText = message || codeMessage[status as number];

    if (options.notifyOnFailed) {
      notification.config({
        duration: 4,
        maxCount: 2,
      });
      notification.error({
        message: `Request error ${status}`,
        description: errorText,
      });
    }
  }
};

export default successHandler;
