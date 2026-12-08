import React, { useEffect, useState } from 'react';
import { Navigate, Outlet, useLocation, useNavigate, useParams } from 'react-router-dom';
import { Spin, Tabs } from 'antd';
import { BarChartOutlined, FireOutlined, ShoppingCartOutlined, TableOutlined } from '@ant-design/icons';
import { request } from '@/request';

const label = (icon: React.ReactNode, text: string) => (
  <span style={{ fontSize: 18, padding: '0 12px' }}>
    {icon} {text}
  </span>
);

// /pos resolves the single POS (creating it on first use) and redirects to it.
export const POSEntry: React.FC = () => {
  const [posId, setPosId] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const list = await request.get({ entity: '/pos/list' });
        let first = (list.result as any[])?.[0];
        if (!first) {
          const created = await request.post({ entity: '/pos', jsonData: { name: 'POS', type: 'retail' } });
          first = created.result;
        }
        if (cancelled) return;
        if (first?._id) setPosId(first._id);
        else setFailed(true);
      } catch {
        if (!cancelled) setFailed(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  if (posId) return <Navigate to={`/pos/${posId}`} replace />;
  if (failed) return <div style={{ padding: 24 }}>Unable to load the POS.</div>;
  return (
    <div style={{ padding: 48, textAlign: 'center' }}>
      <Spin size="large" />
    </div>
  );
};

const POSShell: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const { pathname } = useLocation();
  const navigate = useNavigate();

  const active = ['kds', 'tables', 'reports'].find((k) => pathname.endsWith(`/${k}`)) || 'open';
  const go = (key: string) => navigate(key === 'open' ? `/pos/${id}` : `/pos/${id}/${key}`);

  return (
    <div style={{ height: 'calc(100vh - 60px)', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
      <Tabs
        activeKey={active}
        onChange={go}
        size="large"
        tabBarStyle={{ margin: 0, padding: '0 16px', height: 56, background: '#fff' }}
        items={[
          { key: 'open', label: label(<ShoppingCartOutlined />, 'Open') },
          { key: 'kds', label: label(<FireOutlined />, 'Production') },
          { key: 'tables', label: label(<TableOutlined />, 'Tables') },
          { key: 'reports', label: label(<BarChartOutlined />, 'Reports') },
        ]}
      />
      <div style={{ flex: 1, minHeight: 0, overflow: 'auto' }}>
        <Outlet />
      </div>
    </div>
  );
};

export default POSShell;
