import { useState, useEffect, useRef } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Drawer, Layout, Menu } from 'antd';

import { useAppContext } from '@/context/appContext';

import useLanguage from '@/locale/useLanguage';
import logoIcon from '@/style/images/logo-icon.svg';
import logoText from '@/style/images/logo-text.svg';

import useResponsive from '@/hooks/useResponsive';

import {
  SettingOutlined,
  CustomerServiceOutlined,
  ContainerOutlined,
  FileSyncOutlined,
  DashboardOutlined,
  TagOutlined,
  TagsOutlined,
  UserOutlined,
  CreditCardOutlined,
  FileOutlined,
  ShopOutlined,
  FilterOutlined,
  WalletOutlined,
  ReconciliationOutlined,
  ProductOutlined,
  TeamOutlined,
  UserSwitchOutlined,
  DatabaseOutlined,
  ShoppingOutlined,
  CoffeeOutlined,
  PieChartOutlined,
} from '@ant-design/icons';

const { Sider } = Layout;

export default function Navigation({ drawerOpen, onDrawerClose }: any) {
  const { isMobile }: any = useResponsive();

  return isMobile ? (
    <MobileSidebar open={drawerOpen} onClose={onDrawerClose} />
  ) : (
    <Sidebar collapsible={false} />
  );
}

function Sidebar({ collapsible, isMobile = false, onDrawerClose }: any) {
  let location = useLocation();

  const { state: stateApp, appContextAction } = useAppContext();
  const { isNavMenuClose } = stateApp;
  const { navMenu } = appContextAction;
  const [showLogoApp, setLogoApp]: any = useState(isNavMenuClose);
  const [currentPath, setCurrentPath]: any = useState(location.pathname.slice(1));

  const translate = useLanguage();
  const navigate = useNavigate();

  // close the mobile drawer when a menu entry is followed (not when it opens)
  const lastPath = useRef(location.pathname);
  useEffect(() => {
    if (isMobile && onDrawerClose && lastPath.current !== location.pathname) onDrawerClose();
    lastPath.current = location.pathname;
  }, [location.pathname]);

  const items = [
    {
      key: 'dashboard',
      icon: <DashboardOutlined />,
      label: <Link to={'/dashboard'}>{translate('dashboard')}</Link>,
    },
    {
      key: 'customer',
      icon: <CustomerServiceOutlined />,
      label: <Link to={'/customer'}>{translate('customers')}</Link>,
    },
    {
      key: 'lead',
      icon: <UserSwitchOutlined />,
      label: <Link to={'/lead'}>{translate('leads')}</Link>,
    },

    {
      key: 'salesorder',
      icon: <ShoppingOutlined />,
      label: <Link to={'/salesorder'}>{translate('sales_orders')}</Link>,
    },
    {
      key: 'invoice',
      icon: <ContainerOutlined />,
      label: <Link to={'/invoice'}>{translate('invoices')}</Link>,
    },
    {
      key: 'payment',
      icon: <CreditCardOutlined />,
      label: <Link to={'/payment'}>{translate('payments')}</Link>,
    },
    {
      key: 'paymentMode',
      label: <Link to={'/payment/mode'}>{translate('payments_mode')}</Link>,
      icon: <WalletOutlined />,
    },
    {
      key: 'taxes',
      label: <Link to={'/taxes'}>{translate('taxes')}</Link>,
      icon: <ShopOutlined />,
    },
    {
      key: 'product',
      icon: <ProductOutlined />,
      label: <Link to={'/product'}>{translate('products')}</Link>,
    },
    {
      key: 'productcategory',
      label: <Link to={'/productcategory'}>{translate('products_category')}</Link>,
      icon: <TeamOutlined />,
    },
    {
      key: 'inventorystock',
      label: <Link to={'/inventorystock'}>{translate('inventory_stock')}</Link>,
      icon: <DatabaseOutlined />,
    },
    {
      key: 'pos',
      icon: <CoffeeOutlined />,
      label: <Link to={'/pos'}>{translate('pos')}</Link>,
    },
    {
      key: 'quote',
      icon: <FileOutlined />,
      label: <Link to={'/quote'}>{translate('quotes')}</Link>,
    },
    {
      key: 'generalSettings',
      label: <Link to={'/settings'}>{translate('settings')}</Link>,
      icon: <SettingOutlined />,
    },
    {
      key: 'about',
      label: <Link to={'/about'}>{translate('about')}</Link>,
      icon: <ReconciliationOutlined />,
    },
  ];

  useEffect(() => {
    if (location)
      if (currentPath !== location.pathname) {
        if (location.pathname === '/') {
          setCurrentPath('dashboard');
        } else setCurrentPath(location.pathname.slice(1));
      }
  }, [location, currentPath]);

  useEffect(() => {
    if (isNavMenuClose) {
      setLogoApp(isNavMenuClose);
    }
    const timer = setTimeout(() => {
      if (!isNavMenuClose) {
        setLogoApp(isNavMenuClose);
      }
    }, 200);
    return () => clearTimeout(timer);
  }, [isNavMenuClose]);
  const onCollapse = () => {
    navMenu.collapse();
  };

  return (
    <Sider
      collapsible={collapsible}
      collapsed={collapsible ? isNavMenuClose : collapsible}
      onCollapse={onCollapse}
      className="navigation"
      width={256}
      style={{
        overflow: 'auto',
        height: isMobile ? 'auto' : '100vh',
        width: isMobile ? '100%' : undefined,

        position: isMobile ? 'static' : 'relative',
        bottom: '20px',
        ...(!isMobile && {
          // border: 'none',
          ['left']: '20px',
          top: '20px',
          // borderRadius: '8px',
        }),
      }}
      theme={'light'}
    >
      <div
        className="logo"
        onClick={() => navigate('/')}
        style={{
          cursor: 'pointer',
        }}
      >
        <img src={logoIcon} alt="Logo" style={{ marginLeft: '-5px', height: '40px' }} />

        {!showLogoApp && (
          <img
            src={logoText}
            alt="Logo"
            style={{
              marginTop: '3px',
              marginLeft: '10px',
              height: '38px',
            }}
          />
        )}
      </div>
      <Menu
        items={items}
        mode="inline"
        theme={'light'}
        selectedKeys={[currentPath]}
        style={{
          width: '100%',
        }}
      />
    </Sider>
  );
}

function MobileSidebar({ open, onClose }: any) {
  return (
    <Drawer
      width={260}
      placement={'left'}
      closable={false}
      onClose={onClose}
      open={open}
      styles={{ body: { padding: 0, background: '#fff' } }}
    >
      <Sidebar collapsible={false} isMobile={true} onDrawerClose={onClose} />
    </Drawer>
  );
}
