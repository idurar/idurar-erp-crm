import { useEffect } from 'react';

import { useDispatch, useSelector } from 'react-redux';
import { useNavigate, useLocation } from 'react-router-dom';

import useLanguage from '@/locale/useLanguage';

import { Form, Button, notification } from 'antd';

import { login } from '@/redux/auth/actions';
import { selectAuth } from '@/redux/auth/selectors';
import LoginForm from '@/forms/LoginForm';
import Loading from '@/components/Loading';
import AuthModule from '@/modules/AuthModule';

const LoginPage = () => {
  const translate = useLanguage();
  const { isLoading, isSuccess }: any = useSelector(selectAuth);
  const navigate = useNavigate();
  const location = useLocation();
  // const size = useSize();

  const dispatch: any = useDispatch();
  const onFinish = (values: any) => {
    dispatch(login({ loginData: values }));
  };

  useEffect(() => {
    if (isSuccess) navigate('/');
  }, [isSuccess]);

  useEffect(() => {
    if (location.state?.setupComplete) {
      notification.success({
        message: translate('initialize'),
        description: translate('setup_complete_please_sign_in'),
        duration: 5,
      });
    } else if (location.state?.alreadyInstalled) {
      notification.info({
        message: translate('initialize'),
        description: translate('application_already_installed'),
        duration: 5,
      });
    }
  }, [location]);

  const FormContainer = () => {
    return (
      <Loading isLoading={isLoading}>
        <Form
          layout="vertical"
          name="normal_login"
          className="login-form"
          initialValues={{
            remember: true,
          }}
          onFinish={onFinish}
        >
          <LoginForm />
          <Form.Item>
            <Button
              type="primary"
              htmlType="submit"
              className="login-form-button"
              loading={isLoading}
              size="large"
            >
              {translate('Log in')}
            </Button>
          </Form.Item>
        </Form>
      </Loading>
    );
  };

  return <AuthModule authContent={<FormContainer />} AUTH_TITLE="Sign in" />;
};

export default LoginPage;
