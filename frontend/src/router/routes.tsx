import { lazy } from 'react';

import { Navigate } from 'react-router-dom';

const Logout = lazy(() => import('@/pages/Logout'));
const NotFound = lazy(() => import('@/pages/NotFound'));


const Customer = lazy(() => import('@/pages/Customer'));
const Lead = lazy(() => import('@/pages/Lead'));
const Invoice = lazy(() => import('@/pages/Invoice'));
const InvoiceCreate = lazy(() => import('@/pages/Invoice/InvoiceCreate'));

const InvoiceRead = lazy(() => import('@/pages/Invoice/InvoiceRead'));
const InvoiceUpdate = lazy(() => import('@/pages/Invoice/InvoiceUpdate'));
const InvoiceRecordPayment = lazy(() => import('@/pages/Invoice/InvoiceRecordPayment'));

const Payment = lazy(() => import('@/pages/Payment/index'));
const PaymentRead = lazy(() => import('@/pages/Payment/PaymentRead'));
const PaymentUpdate = lazy(() => import('@/pages/Payment/PaymentUpdate'));

const Taxes = lazy(() => import('@/pages/Taxes'));
const PaymentMode = lazy(() => import('@/pages/PaymentMode'));

const Product = lazy(() => import('@/pages/Product'));
const ProductCategory = lazy(() => import('@/pages/ProductCategory'));
const InventoryStock = lazy(() => import('@/pages/InventoryStock'));

const Quote = lazy(() => import('@/pages/Quote'));
const QuoteCreate = lazy(() => import('@/pages/Quote/QuoteCreate'));
const QuoteRead = lazy(() => import('@/pages/Quote/QuoteRead'));
const QuoteUpdate = lazy(() => import('@/pages/Quote/QuoteUpdate'));

const Settings = lazy(() => import('@/pages/Settings/Settings'));

const SalesOrder = lazy(() => import('@/pages/SalesOrder'));
const POS = lazy(() => import('@/pages/POS'));
const POSShell = lazy(() => import('@/pages/POSShell'));
const POSEntry = lazy(() => import('@/pages/POSShell').then((m) => ({ default: m.POSEntry })));
const POSKDS = lazy(() => import('@/pages/POSKDS'));
const POSTables = lazy(() => import('@/pages/POSTables'));
const POSReports = lazy(() => import('@/pages/POSReports'));
const Dashboard = lazy(() => import('@/pages/Dashboard'));

const Profile = lazy(() => import('@/pages/Profile'));

const About = lazy(() => import('@/pages/About'));

let routes: Record<string, any> = {
  expense: [],
  default: [
    {
      path: '/login',
      element: <Navigate to="/" />,
    },
    {
      path: '/logout',
      element: <Logout />,
    },
    {
      path: '/about',
      element: <About />,
    },
    {
      path: '/',
      element: <Dashboard />,
    },
    {
      path: '/dashboard',
      element: <Dashboard />,
    },
    {
      path: '/customer',
      element: <Customer />,
    },
    {
      path: '/lead',
      element: <Lead />,
    },

    {
      path: '/invoice',
      element: <Invoice />,
    },
    {
      path: '/invoice/create',
      element: <InvoiceCreate />,
    },
    {
      path: '/invoice/read/:id',
      element: <InvoiceRead />,
    },
    {
      path: '/invoice/update/:id',
      element: <InvoiceUpdate />,
    },
    {
      path: '/invoice/pay/:id',
      element: <InvoiceRecordPayment />,
    },
    {
      path: '/payment',
      element: <Payment />,
    },
    {
      path: '/payment/read/:id',
      element: <PaymentRead />,
    },
    {
      path: '/payment/update/:id',
      element: <PaymentUpdate />,
    },
    {
      path: '/taxes',
      element: <Taxes />,
    },
    {
      path: '/payment/mode',
      element: <PaymentMode />,
    },
    {
      path: '/product',
      element: <Product />,
    },
    {
      path: '/productcategory',
      element: <ProductCategory />,
    },
    {
      path: '/inventorystock',
      element: <InventoryStock />,
    },
    {
      path: '/quote',
      element: <Quote />,
    },
    {
      path: '/quote/create',
      element: <QuoteCreate />,
    },
    {
      path: '/quote/read/:id',
      element: <QuoteRead />,
    },
    {
      path: '/quote/update/:id',
      element: <QuoteUpdate />,
    },
    {
      path: '/salesorder',
      element: <SalesOrder />,
    },
    {
      path: '/pos',
      element: <POSEntry />,
    },
    {
      path: '/pos/:id',
      element: <POSShell />,
      children: [
        { index: true, element: <POS /> },
        { path: 'kds', element: <POSKDS /> },
        { path: 'tables', element: <POSTables /> },
        { path: 'reports', element: <POSReports /> },
      ],
    },

    {
      path: '/settings',
      element: <Settings />,
    },
    {
      path: '/settings/edit/:settingsKey',
      element: <Settings />,
    },

    {
      path: '/profile',
      element: <Profile />,
    },
    {
      path: '*',
      element: <NotFound />,
    },
  ],
};

export default routes;
