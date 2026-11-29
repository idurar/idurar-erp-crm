import { lazy, Suspense, useEffect, useState } from 'react';

import { useSelector } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import { selectAuth } from '@/redux/auth/selectors';
import { AppContextProvider } from '@/context/appContext';
import PageLoader from '@/components/PageLoader';
import AuthRouter from '@/router/AuthRouter';
import Localization from '@/locale/Localization';
import { Alert, Button } from 'antd';
import { request } from '@/request';

const ErpApp = lazy(() => import('./ErpApp'));

const DefaultApp = () => (
  <Localization>
    <AppContextProvider>
      <Suspense fallback={<PageLoader />}>
        <ErpApp />
      </Suspense>
    </AppContextProvider>
  </Localization>
);

export default function IdurarOs() {
  const { isLoggedIn }: any = useSelector(selectAuth);
  const navigate = useNavigate();
  const [installChecked, setInstallChecked]: any = useState(false);
  const [setupError, setSetupError]: any = useState(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await request.setupStatus();
        if (cancelled) return;

        // errorHandler returns { success: false, result: null, message } on network/server errors.
        if (!res || !res.success) {
          setInstallChecked(true);
          setSetupError({
            type: 'unreachable',
            message: res?.message || 'Unable to reach the backend setup API. Make sure the backend server is running.',
          });
          return;
        }

        const result = (res.result as { installed?: boolean; configured?: boolean; connected?: boolean; connectionError?: string } | undefined) ?? {};
        const installed = !!result.installed;
        const configured = result.configured;
        const connected = result.connected;

        setInstallChecked(true);

        if (installed) {
          return;
        }

        if (!configured) {
          setSetupError({
            type: 'not_configured',
            message: result.connectionError || 'DATABASE environment variable is not set.',
          });
          return;
        }

        if (!connected) {
          setSetupError({
            type: 'not_connected',
            message: result.connectionError || 'Cannot connect to MongoDB.',
          });
          return;
        }

        navigate('/setup', { replace: true });
      } catch (err) {
        if (cancelled) return;
        setInstallChecked(true);
        setSetupError({
          type: 'unreachable',
          message: 'Unable to reach the backend setup API. Make sure the backend server is running.',
        });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [navigate]);

  console.log(
    '🚀 Welcome to IDURAR ERP CRM! Did you know that we also offer commercial customization services? Contact us at hello@idurarapp.com for more information.',
  );

  if (!installChecked) {
    return <PageLoader />;
  }

  if (setupError) {
    return (
      <div style={{ padding: 40, maxWidth: 560, margin: '0 auto', textAlign: 'center' }}>
        <Alert
          type="error"
          message={setupError.type === 'unreachable' ? 'Backend unreachable' : 'Setup not ready'}
          description={setupError.message}
          showIcon
        />
        {(setupError.type === 'not_configured' || setupError.type === 'not_connected') && (
          <Button type="primary" onClick={() => window.location.reload()} style={{ marginTop: 16 }}>
            Retry
          </Button>
        )}
      </div>
    );
  }

  if (!isLoggedIn)
    return (
      <Localization>
        <AuthRouter />
      </Localization>
    );
  else {
    return <DefaultApp />;
  }
}
