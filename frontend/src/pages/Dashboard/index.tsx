import React, { useEffect, useState } from 'react';
import { Row, Col, Card, Statistic, Spin, Alert, Select, Space, Typography, Tabs, Button, Empty, Tag, Divider } from 'antd';
const { TabPane } = Tabs;
import { DollarOutlined, FileTextOutlined, ShoppingCartOutlined, UserOutlined, ExclamationCircleOutlined, DownOutlined, UpOutlined, StockOutlined, CreditCardOutlined, TeamOutlined, ShoppingOutlined, BarChartOutlined, LineChartOutlined, PieChartOutlined, SyncOutlined } from '@ant-design/icons';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, PieChart, Pie, Cell } from 'recharts';
import { request } from '@/request';
import useLanguage from '@/locale/useLanguage';
import { useSelector } from 'react-redux';
import { RootState } from '@/redux/store';

const { Title, Text } = Typography;

interface DashboardData {
  revenue: {
    thisMonth: number;
    lastMonth: number;
    thisWeek: number;
    thisYear: number;
    changePercent: number;
  };
  invoices: {
    thisMonth: number;
    thisWeek: number;
  };
  outstanding: {
    amount: number;
    count: number;
  };
  overdue: {
    amount: number;
    count: number;
  };
  products: {
    total: number;
    lowStock: number;
    outOfStock: number;
  };
  customers: {
    total: number;
    newThisMonth: number;
  };
  salesOrders: {
    total: number;
    pending: number;
  };
  quotes: {
    total: number;
    pending: number;
  };
  recentActivity: {
    invoices: any[];
    payments: any[];
  };
}

interface ChartDataItem {
  name: string;
  value: number;
}

const Dashboard = () => {
  const translate = useLanguage();
  const auth = useSelector((state: RootState) => state.auth);
  const token = auth?.token;
  const settings = useSelector((state: RootState) => state.settings);
  const currency = settings?.money_format_settings?.default_currency_code || 'USD';

  const [data, setData] = useState<DashboardData | null>(null);
  const [revenueChart, setRevenueChart] = useState<{ labels: string[]; data: number[] }>({ labels: [], data: [] });
  const [topProducts, setTopProducts] = useState<any[]>([]);
  const [lowStock, setLowStock] = useState<any>(null);
  const [inventoryValuation, setInventoryValuation] = useState<any>(null);
  const [paymentBreakdown, setPaymentBreakdown] = useState<any>(null);
  const [topCustomers, setTopCustomers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('overview');

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('en-US', { style: 'currency', currency }).format(amount);
  };

  const formatNumber = (num: number) => {
    return new Intl.NumberFormat('en-US').format(num);
  };

  const fetchDashboardData = async () => {
    try {
      setLoading(true);
      const [
        overviewRes,
        revenueChartRes,
        topProductsRes,
        lowStockRes,
        inventoryValuationRes,
        paymentBreakdownRes,
        topCustomersRes,
      ] = await Promise.all([
        request.get({ entity: '/dashboard/overview' }),
        request.get({ entity: '/dashboard/revenue-chart' }),
        request.get({ entity: '/dashboard/top-products?limit=5' }),
        request.get({ entity: '/dashboard/low-stock' }),
        request.get({ entity: '/dashboard/inventory-valuation' }),
        request.get({ entity: '/dashboard/payment-breakdown' }),
        request.get({ entity: '/dashboard/top-customers?limit=5' }),
      ]);

      if (overviewRes.success) setData(overviewRes.result as DashboardData);
      if (revenueChartRes.success) setRevenueChart(revenueChartRes.result as { labels: string[]; data: number[] });
      if (topProductsRes.success) setTopProducts(topProductsRes.result as any[]);
      if (lowStockRes.success) setLowStock(lowStockRes.result);
      if (inventoryValuationRes.success) setInventoryValuation(inventoryValuationRes.result);
      if (paymentBreakdownRes.success) setPaymentBreakdown(paymentBreakdownRes.result);
      if (topCustomersRes.success) setTopCustomers(topCustomersRes.result as any[]);
    } catch (error) {
      console.error('Failed to fetch dashboard data:', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDashboardData();
  }, [token]);

  if (loading) {
    return (
      <div style={{ padding: 24, textAlign: 'center' }}>
        <Spin size="large">{translate('loading')}</Spin>
      </div>
    );
  }

  if (!data) {
    return (
      <Alert message={translate('failed_to_load_dashboard')} type="error" showIcon style={{ margin: 24 }} />
    );
  }

  const stats = [
    {
      title: translate('revenue_this_month'),
      value: formatCurrency(data.revenue.thisMonth),
      icon: <DollarOutlined style={{ color: '#52c41a' }} />,
      change: data.revenue.changePercent >= 0 ? `+${data.revenue.changePercent}%` : `${data.revenue.changePercent}%`,
      changeIcon: data.revenue.changePercent >= 0 ? <UpOutlined /> : <DownOutlined />,
      changeColor: data.revenue.changePercent >= 0 ? '#52c41a' : '#ff4d4f',
    },
    {
      title: translate('invoices_this_month'),
      value: formatNumber(data.invoices.thisMonth),
      icon: <FileTextOutlined style={{ color: '#1890ff' }} />,
    },
    {
      title: translate('outstanding_amount'),
      value: formatCurrency(data.outstanding.amount),
      icon: <ShoppingCartOutlined style={{ color: '#faad14' }} />,
      subTitle: `${data.outstanding.count} ${translate('invoices')}`,
    },
    {
      title: translate('overdue_amount'),
      value: formatCurrency(data.overdue.amount),
      icon: <ExclamationCircleOutlined style={{ color: '#ff4d4f' }} />,
      subTitle: `${data.overdue.count} ${translate('invoices')}`,
    },
    {
      title: translate('total_products'),
      value: formatNumber(data.products.total),
      icon: <StockOutlined style={{ color: '#722ed1' }} />,
      subTitle: `${data.products.lowStock} ${translate('low_stock')}, ${data.products.outOfStock} ${translate('out_of_stock')}`,
    },
    {
      title: translate('total_customers'),
      value: formatNumber(data.customers.total),
      icon: <UserOutlined style={{ color: '#13c2c2' }} />,
      subTitle: `+${data.customers.newThisMonth} ${translate('this_month')}`,
    },
  ];

  const COLORS = ['#52008c', '#1890ff', '#52c41a', '#faad14', '#f5222d', '#722ed1', '#13c2c2', '#eb2f96'];

  return (
    <div className="dashboard-page" style={{ padding: 24, background: '#f5f5f5', minHeight: '100vh' }}>
      {/* Header */}
      <div className="dashboard-header" style={{ marginBottom: 24, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div>
          <Title level={2} className="dashboard-title" style={{ margin: 0 }}>{translate('dashboard')}</Title>
          <Text type="secondary">{translate('dashboard_subtitle')}</Text>
        </div>
        <Button type="primary" icon={<SyncOutlined />} onClick={fetchDashboardData}>
          {translate('refresh')}
        </Button>
      </div>

      {/* Stats Cards */}
      <Row gutter={[16, 16]} style={{ marginBottom: 24 }}>
        {stats.map((stat, index) => (
          <Col key={index} xs={24} sm={12} lg={8} xl={4}>
            <Card
              style={{ borderRadius: 12, boxShadow: '0 2px 8px rgba(0,0,0,0.06)' }}
              extra={<span style={{ fontSize: 24 }}>{stat.icon}</span>}
            >
              <Statistic
                title={stat.title}
                value={stat.value}
                valueStyle={{ fontSize: 24, fontWeight: 600 }}
                prefix={stat.change && (
                  <span style={{ color: stat.changeColor, display: 'flex', alignItems: 'center', gap: 4, marginRight: 8 }}>
                    {stat.changeIcon} {stat.change}
                  </span>
                )}
              />
              {stat.subTitle && <Text type="secondary" style={{ display: 'block', marginTop: 8, fontSize: 12 }}>{stat.subTitle}</Text>}
            </Card>
          </Col>
        ))}
      </Row>

      {/* Tabs for detailed views */}
      <Tabs activeKey={activeTab} onChange={setActiveTab} animated={true} style={{ background: '#fff', borderRadius: 12, boxShadow: '0 2px 8px rgba(0,0,0,0.06)' }}>
        <TabPane tab={<span style={{ display: 'flex', alignItems: 'center', gap: 8 }}><BarChartOutlined /> {translate('overview')}</span>} key="overview">
          <div className="dashboard-tabpane">
            {/* Revenue Chart */}
            <Card title={<span style={{ display: 'flex', alignItems: 'center', gap: 8 }}><LineChartOutlined /> {translate('revenue_trend')}</span>} style={{ marginBottom: 24, borderRadius: 8 }}>
              <div style={{ height: 300 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={revenueChart.labels.map((label, i) => ({ name: label, value: revenueChart.data[i] }))}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                    <XAxis dataKey="name" stroke="#999" fontSize={12} />
                    <YAxis stroke="#999" fontSize={12} tickFormatter={v => formatCurrency(v)} />
                    <Tooltip formatter={(value: number) => [formatCurrency(value), translate('revenue')]} />
                    <Line
                      type="monotone"
                      dataKey="value"
                      stroke="#52008c"
                      strokeWidth={2}
                      dot={{ fill: '#52008c', strokeWidth: 2, r: 4 }}
                      activeDot={{ r: 6 }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </Card>

            {/* Top Products & Low Stock */}
            <Row gutter={16}>
              <Col xs={24} lg={12}>
                <Card title={<span style={{ display: 'flex', alignItems: 'center', gap: 8 }}><ShoppingOutlined /> {translate('top_products')}</span>} style={{ borderRadius: 8 }}>
                  {topProducts.length === 0 ? (
                    <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={translate('no_sales_data')} style={{ padding: 32 }} />
                  ) : (
                    <div style={{ maxHeight: 400, overflow: 'auto' }}>
                      {topProducts.map((product, index) => (
                        <div key={product._id} style={{ display: 'flex', alignItems: 'center', padding: '12px 0', borderBottom: index < topProducts.length - 1 ? '1px solid #f0f0f0' : 'none' }}>
                          <div style={{ width: 28, height: 28, borderRadius: '50%', background: COLORS[index % COLORS.length], display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff', fontWeight: 600, fontSize: 12, marginRight: 12 }}>
                            {index + 1}
                          </div>
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <div style={{ fontWeight: 500, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{product.name}</div>
                            <Text type="secondary" style={{ fontSize: 12 }}>
                              {product.totalQuantity} {translate('units_sold')} • {formatCurrency(product.totalRevenue)} {translate('revenue')}
                            </Text>
                          </div>
                          <div style={{ textAlign: 'right' }}>
                            <div style={{ fontWeight: 600, color: '#52008c' }}>{formatCurrency(product.totalRevenue)}</div>
                            <Text type="secondary" style={{ fontSize: 11 }}>{product.orderCount} {translate('orders')}</Text>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </Card>
              </Col>

              <Col xs={24} lg={12}>
                <Card title={<span style={{ display: 'flex', alignItems: 'center', gap: 8 }}><ExclamationCircleOutlined /> {translate('low_stock_alerts')}</span>} style={{ borderRadius: 8 }}>
                  {lowStock && lowStock.summary.total > 0 ? (
                    <div style={{ maxHeight: 400, overflow: 'auto' }}>
                      {[
                        { items: lowStock.outOfStock, label: translate('out_of_stock'), color: '#ff4d4f', icon: <ExclamationCircleOutlined /> },
                        { items: lowStock.critical, label: translate('critical'), color: '#faad14', icon: <ExclamationCircleOutlined style={{ color: '#faad14' }} /> },
                        { items: lowStock.warning, label: translate('warning'), color: '#1890ff', icon: <ExclamationCircleOutlined style={{ color: '#1890ff' }} /> },
                      ].map(group => group.items.length > 0 && (
                        <div key={group.label}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '8px 0 4px', color: group.color, fontWeight: 500, fontSize: 12, textTransform: 'uppercase' }}>
                            {group.icon} {group.label} ({group.items.length})
                          </div>
                          {group.items.map((product: any) => (
                            <div key={product._id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 0', borderBottom: '1px solid #f5f5f5' }}>
                              <div style={{ minWidth: 0 }}>
                                <div style={{ fontWeight: 500, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{product.name}</div>
                                <Text type="secondary" style={{ fontSize: 11 }}>{product.sku || ''} • {product.category?.name || translate('uncategorized')}</Text>
                              </div>
                              <div style={{ display: 'flex', alignItems: 'center', gap: 12, textAlign: 'right' }}>
                                <span style={{ fontWeight: 600, color: group.color }}>
                                  {product.availableQuantity} / {product.minStock} {product.unit}
                                </span>
                                <span style={{ color: '#999', fontSize: 12 }}>{formatCurrency(product.stockQuantity * product.costPrice)}</span>
                              </div>
                            </div>
                          ))}
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div style={{ textAlign: 'center', padding: 32 }}>
                      <ExclamationCircleOutlined style={{ fontSize: 48, color: '#52c41a', marginBottom: 16 }} />
                      <Text type="secondary">{translate('all_products_stocked')}</Text>
                    </div>
                  )}
                </Card>
              </Col>
            </Row>
          </div>
        </TabPane>

        <TabPane tab={<span style={{ display: 'flex', alignItems: 'center', gap: 8 }}><PieChartOutlined /> {translate('analytics')}</span>} key="analytics">
          <div style={{ padding: 24 }}>
            <Row gutter={16}>
              <Col xs={24} lg={12}>
                <Card title={<span style={{ display: 'flex', alignItems: 'center', gap: 8 }}><DollarOutlined /> {translate('inventory_valuation')}</span>} style={{ borderRadius: 8, height: '100%' }}>
                  {inventoryValuation && (
                    <>
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 16, marginBottom: 24 }}>
                        <Statistic title={translate('cost_value')} value={formatCurrency(inventoryValuation.summary.totalCostValue)} precision={2} />
                        <Statistic title={translate('retail_value')} value={formatCurrency(inventoryValuation.summary.totalRetailValue)} precision={2} />
                        <Statistic title={translate('potential_profit')} value={formatCurrency(inventoryValuation.summary.potentialProfit)} precision={2} valueStyle={{ color: '#52c41a' }} />
                        <Statistic title={translate('margin')} value={`${inventoryValuation.summary.marginPercent}%`} valueStyle={{ color: '#1890ff' }} />
                      </div>
                      <Divider />
                      <div style={{ height: 280 }}>
                        <ResponsiveContainer width="100%" height="100%">
                          <PieChart>
                            <Pie
                              data={Object.entries(inventoryValuation.byCategory).map(([name, data]: [string, any], i) => ({
                                name,
                                value: data.retailValue,
                                color: COLORS[i % COLORS.length],
                              }))}
                              cx="50%"
                              cy="50%"
                              innerRadius={60}
                              outerRadius={100}
                              fill="#8884d8"
                              paddingAngle={2}
                              dataKey="value"
                              nameKey="name"
                              label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}
                            >
                              {Object.entries(inventoryValuation.byCategory).map((_, i) => (
                                <Cell key={`cell-${i}`} fill={COLORS[i % COLORS.length]} />
                              ))}
                            </Pie>
                            <Tooltip formatter={(value: number) => [formatCurrency(value), translate('retail_value')]} />
                          </PieChart>
                        </ResponsiveContainer>
                      </div>
                    </>
                  )}
                </Card>
              </Col>

              <Col xs={24} lg={12}>
                <Card title={<span style={{ display: 'flex', alignItems: 'center', gap: 8 }}><CreditCardOutlined /> {translate('payment_methods')}</span>} style={{ borderRadius: 8, height: '100%' }}>
                  {paymentBreakdown && paymentBreakdown.breakdown.length > 0 ? (
                    <div style={{ maxHeight: 450, overflow: 'auto' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 16, paddingBottom: 16, borderBottom: '1px solid #f0f0f0' }}>
                        <span>{translate('total_collected')}</span>
                        <span style={{ fontWeight: 600, fontSize: 18, color: '#52008c' }}>{formatCurrency(paymentBreakdown.total)}</span>
                      </div>
                      {paymentBreakdown.breakdown.map((item: any, index: number) => (
                        <div key={item.method} style={{ display: 'flex', alignItems: 'center', padding: '12px 0', borderBottom: index < paymentBreakdown.breakdown.length - 1 ? '1px solid #f0f0f0' : 'none' }}>
                          <div style={{ width: 12, height: 12, borderRadius: '50%', background: COLORS[index % COLORS.length], marginRight: 12 }} />
                          <div style={{ flex: 1 }}>
                            <div style={{ fontWeight: 500 }}>{item.method}</div>
                            <Text type="secondary" style={{ fontSize: 12 }}>{item.count} {translate('transactions')}</Text>
                          </div>
                          <div style={{ textAlign: 'right' }}>
                            <div style={{ fontWeight: 600 }}>{formatCurrency(item.amount)}</div>
                            <Text type="secondary" style={{ fontSize: 11 }}>{item.percentage}%</Text>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={translate('no_payment_data')} style={{ padding: 32 }} />
                  )}
                </Card>
              </Col>
            </Row>

            <Row gutter={16} style={{ marginTop: 16 }}>
              <Col xs={24}>
                <Card title={<span style={{ display: 'flex', alignItems: 'center', gap: 8 }}><TeamOutlined /> {translate('top_customers')}</span>} style={{ borderRadius: 8 }}>
                  {topCustomers.length > 0 ? (
                    <div style={{ maxHeight: 350, overflow: 'auto' }}>
                      {topCustomers.map((customer: any, index: number) => (
                        <div key={customer._id} style={{ display: 'flex', alignItems: 'center', padding: '12px 0', borderBottom: index < topCustomers.length - 1 ? '1px solid #f0f0f0' : 'none' }}>
                          <div style={{ width: 28, height: 28, borderRadius: '50%', background: COLORS[index % COLORS.length], display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff', fontWeight: 600, fontSize: 12, marginRight: 12 }}>
                            {index + 1}
                          </div>
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <div style={{ fontWeight: 500, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{customer.name || translate('unknown_customer')}</div>
                            <Text type="secondary" style={{ fontSize: 12 }}>
                              {customer.email || ''} {customer.phone ? `• ${customer.phone}` : ''}
                            </Text>
                          </div>
                          <div style={{ textAlign: 'right', marginRight: 16 }}>
                            <div style={{ fontWeight: 600, color: '#52008c' }}>{formatCurrency(customer.totalSpent)}</div>
                            <Text type="secondary" style={{ fontSize: 11 }}>{customer.orderCount} {translate('orders')}</Text>
                          </div>
                          <div style={{ textAlign: 'right', minWidth: 100 }}>
                            <Text type="secondary" style={{ fontSize: 11 }}>
                              {customer.lastOrder ? new Date(customer.lastOrder).toLocaleDateString() : '-'}
                            </Text>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={translate('no_customer_data')} style={{ padding: 32 }} />
                  )}
                </Card>
              </Col>
            </Row>
          </div>
        </TabPane>

        <TabPane tab={<span style={{ display: 'flex', alignItems: 'center', gap: 8 }}><ShoppingCartOutlined /> {translate('recent_activity')}</span>} key="activity">
          <div style={{ padding: 24 }}>
            <Row gutter={16}>
              <Col xs={24} lg={12}>
                <Card title={<span style={{ display: 'flex', alignItems: 'center', gap: 8 }}><FileTextOutlined /> {translate('recent_invoices')}</span>} style={{ borderRadius: 8 }}>
                  {data.recentActivity.invoices.length > 0 ? (
                    <div style={{ maxHeight: 500, overflow: 'auto' }}>
                      {data.recentActivity.invoices.map((invoice: any) => (
                        <div key={invoice._id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '12px 0', borderBottom: '1px solid #f0f0f0' }}>
                          <div>
                            <div style={{ fontWeight: 500 }}>#{invoice.number} - {invoice.client?.name || translate('unknown')}</div>
                            <Text type="secondary" style={{ fontSize: 12 }}>{new Date(invoice.created).toLocaleString()}</Text>
                          </div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 12, textAlign: 'right' }}>
                            <span style={{ fontWeight: 600, color: '#52008c' }}>{formatCurrency(invoice.total)}</span>
                            <Tag color={invoice.paymentStatus === 'paid' ? 'green' : invoice.paymentStatus === 'partially' ? 'gold' : 'red'}>
                              {translate(invoice.paymentStatus)}
                            </Tag>
                            <Tag color={invoice.status === 'draft' ? 'default' : invoice.status === 'sent' ? 'blue' : invoice.status === 'cancelled' ? 'red' : 'green'}>
                              {translate(invoice.status)}
                            </Tag>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={translate('no_recent_invoices')} style={{ padding: 32 }} />
                  )}
                </Card>
              </Col>

              <Col xs={24} lg={12}>
                <Card title={<span style={{ display: 'flex', alignItems: 'center', gap: 8 }}><CreditCardOutlined /> {translate('recent_payments')}</span>} style={{ borderRadius: 8 }}>
                  {data.recentActivity.payments.length > 0 ? (
                    <div style={{ maxHeight: 500, overflow: 'auto' }}>
                      {data.recentActivity.payments.map((payment: any) => (
                        <div key={payment._id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '12px 0', borderBottom: '1px solid #f0f0f0' }}>
                          <div>
                            <div style={{ fontWeight: 500 }}>{payment.number} - {payment.client?.name || translate('unknown')}</div>
                            <Text type="secondary" style={{ fontSize: 12 }}>{new Date(payment.created).toLocaleString()}</Text>
                          </div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 12, textAlign: 'right' }}>
                            <span style={{ fontWeight: 600, color: '#52c41a' }}>{formatCurrency(payment.amount)}</span>
                            <Tag color="blue">{payment.paymentMethod}</Tag>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={translate('no_recent_payments')} style={{ padding: 32 }} />
                  )}
                </Card>
              </Col>
            </Row>
          </div>
        </TabPane>
      </Tabs>
    </div>
  );
};

export default Dashboard;