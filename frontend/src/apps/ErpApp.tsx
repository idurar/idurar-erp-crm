import { useLayoutEffect, useState } from 'react';

import { useDispatch, useSelector } from 'react-redux';

import { Layout } from 'antd';

import Navigation from '@/apps/Navigation/NavigationContainer';

import HeaderContent from '@/apps/Header/HeaderContainer';
import PageLoader from '@/components/PageLoader';

import { settingsAction } from '@/redux/settings/actions';

import { selectSettings } from '@/redux/settings/selectors';

import AppRouter from '@/router/AppRouter';

import useResponsive from '@/hooks/useResponsive';

export default function ErpCrmApp() {
  const { Content } = Layout;

  const { isMobile }: any = useResponsive();

  const [isDrawerOpen, setDrawerOpen] = useState(false);

  const dispatch: any = useDispatch();

  useLayoutEffect(() => {
    dispatch(settingsAction.list({ entity: 'setting' }));
  }, []);

  const { isSuccess: settingIsloaded }: any = useSelector(selectSettings);

  if (settingIsloaded)
    return (
      <Layout className="app-shell" hasSider={!isMobile}>
        <Navigation drawerOpen={isDrawerOpen} onDrawerClose={() => setDrawerOpen(false)} />
        <Layout>
          <HeaderContent onMenuClick={isMobile ? () => setDrawerOpen(true) : undefined} />
          <Content className="app-content">
            <AppRouter />
          </Content>
        </Layout>
      </Layout>
    );
  else return <PageLoader />;
}
