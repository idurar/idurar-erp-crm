import { notification } from 'antd';
import type { ApiResponse } from './request';
import codeMessage from './codeMessage';

import { AxiosError } from 'axios';

const errorHandler = (error: AxiosError | unknown, options: Record<string, unknown> = {}): ApiResponse => {
  const { notifyOnFailed = true } = options;

  const response = (error as { response?: any })?.response;

  if (!navigator.onLine) {
    if (notifyOnFailed) {
      notification.config({
        duration: 15,
        maxCount: 1,
      });
      notification.error({
        message: 'No internet connection',
        description: 'Cannot connect to the Internet, Check your internet network',
      });
    }
    return {
      success: false,
      result: null,
      message: 'Cannot connect to the server, Check your internet network',
    };
  }

  if (!response) {
    if (notifyOnFailed) {
      notification.config({
        duration: 20,
        maxCount: 1,
      });
    }
    return {
      success: false,
      result: null,
      message: 'Cannot connect to the server, Contact your Account administrator',
    };
  }

  if (response && response.data && response.data.jwtExpired) {
    const result = window.localStorage.getItem('auth');
    const jsonFile = window.localStorage.getItem('isLogout');
    const { isLogout } = (jsonFile && JSON.parse(jsonFile)) || false;
    window.localStorage.removeItem('auth');
    window.localStorage.removeItem('isLogout');
    if (result || isLogout) {
      window.location.href = '/logout';
    }
  }

  if (response && response.status) {
    const message = response.data && response.data.message;

    const errorText = message || codeMessage[response.status as number];
    const { status } = response;

    if (notifyOnFailed) {
      notification.config({
        duration: 20,
        maxCount: 2,
      });
      notification.error({
        message: `Request error ${status}`,
        description: errorText,
      });
    }

    if (response?.data?.error?.name === 'JsonWebTokenError') {
      window.localStorage.removeItem('auth');
      window.localStorage.removeItem('isLogout');
      window.location.href = '/logout';
      return {
        success: false,
        result: null,
        message: 'Session expired',
      };
    }
    return response.data;
  }

  if (notifyOnFailed) {
    notification.config({
      duration: 15,
      maxCount: 1,
    });

    if (navigator.onLine) {
      notification.error({
        message: 'Problem connecting to server',
        description: 'Cannot connect to the server, Try again later',
      });
    } else {
      notification.error({
        message: 'No internet connection',
        description: 'Cannot connect to the Internet, Check your internet network',
      });
    }
  }
  return {
    success: false,
    result: null,
    message: navigator.onLine
      ? 'Cannot connect to the server, Contact your Account administrator'
      : 'Cannot connect to the server, Check your internet network',
  };
};

export default errorHandler;
