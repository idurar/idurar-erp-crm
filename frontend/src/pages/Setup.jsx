import { useEffect, useState } from 'react';

import { useNavigate } from 'react-router-dom';
import { Form, Input, Button, Select, Steps, Alert, Typography, Space } from 'antd';
import useLanguage from '@/locale/useLanguage';

import AuthModule from '@/modules/AuthModule';
import { request } from '@/request';

const { Title, Text } = Typography;

export default function Setup() {
  const translate = useLanguage();
  const navigate = useNavigate();
  const [form] = Form.useForm();
  const [current, setCurrent] = useState(0);
  const [loading, setLoading] = useState(false);
  const [checking, setChecking] = useState(true);
  const [installed, setInstalled] = useState(false);
  const [needsDatabaseUrl, setNeedsDatabaseUrl] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const res = await request.setupStatus();
      if (cancelled) return;
      if (res?.result) setNeedsDatabaseUrl(!!res.result.needsDatabaseUrl);
      if (res && res.result && res.result.installed) {
        setInstalled(true);
        navigate('/login', { replace: true, state: { alreadyInstalled: true } });
      }
      setChecking(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [navigate]);

  const onFinish = async () => {
    // Fields from earlier steps are unmounted, so read the whole store.
    const values = form.getFieldsValue(true);
    setLoading(true);
    setError(null);
    const jsonData = {
      name: values.name,
      email: values.email,
      password: values.password,
      confirmPassword: values.confirmPassword,
      companyName: values.companyName,
      country: values.country,
      databaseUrl: values.databaseUrl,
      timezone: values.timezone,
      language: values.language,
      currency: values.currency,
    };
    const res = await request.setup({ jsonData });
    setLoading(false);
    if (res && res.success) {
      navigate('/login', { replace: true, state: { setupComplete: true } });
    } else {
      setError((res && (res.errorMessage || res.message)) || 'Setup failed.');
    }
  };

  if (checking) {
    return <div style={{ padding: 40, textAlign: 'center' }}>Checking installation...</div>;
  }

  if (installed) {
    return null;
  }

  const steps = [
    { title: translate('owner_account') },
    { title: translate('organization') },
    { title: translate('review') },
  ];

  const FormContainer = () => (
    <Form form={form} layout="vertical" onFinish={onFinish} initialValues={{ language: 'en_us' }}>
      {error && <Alert type="error" message={error} style={{ marginBottom: 16 }} showIcon />}

      {current === 0 && (
        <>
          {needsDatabaseUrl && (
            <Form.Item
              name="databaseUrl"
              label={translate('mongodb_url')}
              rules={[
                { required: true },
                { pattern: /^mongodb(\+srv)?:\/\//, message: 'Invalid MongoDB URL format' },
              ]}
              extra="Not stored on disk. Also set it as the DATABASE environment variable."
            >
              <Input placeholder="mongodb+srv://user:pass@host/dbname" />
            </Form.Item>
          )}
          <Form.Item name="name" label={translate('full_name')} rules={[{ required: true }]}>
            <Input />
          </Form.Item>
          <Form.Item
            name="email"
            label={translate('email')}
            rules={[{ required: true, type: 'email' }]}
          >
            <Input />
          </Form.Item>
          <Form.Item
            name="password"
            label={translate('password')}
            rules={[
              { required: true, min: 8 },
              { pattern: /[a-z]/, message: 'Must contain at least one lowercase letter' },
              { pattern: /[0-9]/, message: 'Must contain at least one number' },
            ]}
            hasFeedback
          >
            <Input.Password />
          </Form.Item>
          <Form.Item
            name="confirmPassword"
            label={translate('confirm_password')}
            dependencies={['password']}
            hasFeedback
            rules={[
              { required: true },
              ({ getFieldValue }) => ({
                validator(_, value) {
                  if (!value || getFieldValue('password') === value) return Promise.resolve();
                  return Promise.reject(new Error('Passwords do not match'));
                },
              }),
            ]}
          >
            <Input.Password />
          </Form.Item>
        </>
      )}

      {current === 1 && (
        <>
          <Form.Item name="companyName" label={translate('company_name')}>
            <Input />
          </Form.Item>
          <Form.Item name="country" label={translate('country')}>
            <Input />
          </Form.Item>
          <Form.Item name="timezone" label={translate('timezone')}>
            <Input placeholder="UTC" />
          </Form.Item>
          <Form.Item name="language" label={translate('language')}>
            <Select
              options={[
                { value: 'en_us', label: 'English (US)' },
              ]}
            />
          </Form.Item>
          <Form.Item name="currency" label={translate('currency_code')}>
            <Input placeholder="USD" />
          </Form.Item>
        </>
      )}

      {current === 2 && (
        <Space direction="vertical">
          <Text>{translate('review')}</Text>
        </Space>
      )}

      <Space style={{ marginTop: 16 }}>
        {current > 0 && (
          <Button onClick={() => setCurrent(current - 1)}>{translate('back')}</Button>
        )}
        {current < steps.length - 1 && (
          <Button type="primary" onClick={() => setCurrent(current + 1)}>
            {translate('next')}
          </Button>
        )}
        {current === steps.length - 1 && (
          <Button type="primary" htmlType="submit" loading={loading}>
            {translate('initialize')}
          </Button>
        )}
      </Space>
    </Form>
  );

  return (
    <AuthModule authContent={<FormContainer />} AUTH_TITLE={translate('first_time_setup')} isForRegistre />
  );
}