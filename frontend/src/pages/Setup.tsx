import { useEffect, useState } from 'react';

import { useNavigate } from 'react-router-dom';
import {
  Form,
  Input,
  Button,
  Select,
  Alert,
  Typography,
  Space,
  Spin,
} from 'antd';
import useLanguage from '@/locale/useLanguage';

import AuthModule from '@/modules/AuthModule';
import { request } from '@/request';

const { Title, Text } = Typography;

const STATUS_NOT_CONFIGURED = 'not_configured';
const STATUS_NOT_CONNECTED = 'not_connected';
const STATUS_INSTALLED = 'installed';
const STATUS_READY = 'ready';

export default function Setup() {
  const translate = useLanguage();
  const navigate = useNavigate();
  const [form] = Form.useForm();
  const [current, setCurrent]: any = useState(0);
  const [loading, setLoading]: any = useState(false);
  const [checking, setChecking]: any = useState(true);
  const [status, setStatus]: any = useState(null);
  const [connectionError, setConnectionError]: any = useState(null);
  const [error, setError]: any = useState(null);

  const checkStatus = async () => {
    setChecking(true);
    setError(null);
    try {
      const res = await request.setupStatus();
      if (res?.result) {
        const { installed, configured, connected, connectionError } = (res.result as { installed?: boolean; configured?: boolean; connected?: boolean; connectionError?: string }) || {};
        setConnectionError(connectionError || null);

        if (installed) {
          setStatus(STATUS_INSTALLED);
          navigate('/login', { replace: true, state: { alreadyInstalled: true } });
          return;
        }
        if (!configured) {
          setStatus(STATUS_NOT_CONFIGURED);
          return;
        }
        if (!connected) {
          setStatus(STATUS_NOT_CONNECTED);
          return;
        }
        setStatus(STATUS_READY);
      } else {
        setStatus(STATUS_NOT_CONFIGURED);
        setConnectionError('Unable to reach the setup API. Is the backend server running?');
      }
    } catch (err) {
      setStatus(STATUS_NOT_CONFIGURED);
      setConnectionError('Unable to reach the setup API. Is the backend server running?');
    } finally {
      setChecking(false);
    }
  };
  // timezone dropdown option logic
  const timezoneOptions = (() => {
    const zones: string[] =
      typeof (Intl as any).supportedValuesOf === 'function'
        ? (Intl as any).supportedValuesOf('timeZone')
        : ['Asia/Kolkata', 'America/New_York', 'Europe/London']; // fallback for old browsers
    return Array.from(new Set(['UTC', ...zones])).map((tz) => ({
      value: tz,
      label: tz.replace(/_/g, ' '),
    }));
  })();
  //
  useEffect(() => {
    let cancelled = false;
    if (!cancelled) {
      checkStatus();
    }
    return () => {
      cancelled = true;
    };
  }, []);

  const retry = () => {
    checkStatus();
  };

  const onFinish = async () => {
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
      timezone: values.timezone,
      language: values.language,
      currency: values.currency,
    };
    try {
      const res = await request.setup({ jsonData });
      setLoading(false);
      if (res && res.success) {
        navigate('/login', { replace: true, state: { setupComplete: true } });
      } else {
        setError((res && (res.errorMessage || res.message)) || 'Setup failed.');
      }
    } catch (err) {
      setLoading(false);
      setError(err && (err as { message?: string }).message ? (err as { message?: string }).message : 'Setup failed.');
    }
  };

  if (checking) {
    return (
      <div style={{ padding: 40, textAlign: 'center' }}>
        <Spin size="large" />
        <p style={{ marginTop: 16 }}>Checking installation status…</p>
      </div>
    );
  }

  // Already installed → redirect handled above, but render nothing as fallback.
  if (status === STATUS_INSTALLED) {
    return null;
  }

  // Not configured → DATABASE env missing. Tell the developer what to do.
  if (status === STATUS_NOT_CONFIGURED) {
    return (
      <div style={{ padding: 40, maxWidth: 560, margin: '0 auto' }}>
        <Alert
          type="error"
          message="Database not configured"
          description={
            <>
              <p>The <code>DATABASE</code> environment variable is not set.</p>
              <p>Add it to <code>backend/.env</code> or the server environment, then restart the backend:</p>
              <pre style={{ margin: '12px 0', padding: 12, background: '#f6f8fa', borderRadius: 4, overflow: 'auto' }}>
                DATABASE = "mongodb://localhost:27017/idurar"
              </pre>
              <p>After setting it, restart the backend and click <strong>Retry</strong>.</p>
            </>
          }
          showIcon
        />
        <Space style={{ marginTop: 24 }}>
          <Button type="primary" onClick={retry}>
            Retry
          </Button>
        </Space>
      </div>
    );
  }

  // Configured but not connected → MongoDB not reachable.
  if (status === STATUS_NOT_CONNECTED) {
    return (
      <div style={{ padding: 40, maxWidth: 560, margin: '0 auto' }}>
        <Alert
          type="error"
          message="Cannot connect to MongoDB"
          description={
            <>
              <p>The <code>DATABASE</code> url is set, but the backend cannot connect to MongoDB.</p>
              {connectionError && <p>{connectionError}</p>}
              <p>Make sure MongoDB is running and the DATABASE url in <code>backend/.env</code> is correct.</p>
            </>
          }
          showIcon
        />
        <Space style={{ marginTop: 24 }}>
          <Button type="primary" onClick={retry}>
            Retry
          </Button>
        </Space>
      </div>
    );
  }

  // Ready → show the 2-step setup form.
  const steps = [
    { title: translate('owner_account') },
    { title: translate('organization') },
  ];

  const FormContainer = () => (
    <Form form={form} layout="vertical" onFinish={onFinish} initialValues={{ language: 'en_us' }}>
      {error && <Alert type="error" message={error} style={{ marginBottom: 16 }} showIcon />}

      {current === 0 && (
        <>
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
              ({ getFieldValue }: any) => ({
                validator(_: any, value: any) {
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
          {/* <Form.Item name="timezone" label={translate('timezone')}>
            <Input placeholder="UTC" />
          </Form.Item> */}
          <Form.Item name="timezone" label={translate('timezone')}>
          <Select
            showSearch
            placeholder="Select timezone"
            options={timezoneOptions}
            optionFilterProp="label"
          />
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

      <Space style={{ marginTop: 24 }}>
        {current > 0 && (
          <Button onClick={() => setCurrent(current - 1)}>{translate('back')}</Button>
        )}
        {current < steps.length - 1 && (
          <Button type="primary" onClick={() => setCurrent(current + 1)}>
            {translate('next')}
          </Button>
        )}
        {current === steps.length - 1 && (
          <Button type="primary" htmlType="submit" loading={loading} disabled={loading}>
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
