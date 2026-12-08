import React, { useState, useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Button, Card, Row, Col, Tabs, Spin, Modal, Form, Input, Select, Space, Tag, Badge, Divider, Alert, List, Avatar, Empty, Statistic, Popconfirm, InputNumber, notification } from 'antd';
import { PlusOutlined, ShoppingCartOutlined, DeleteOutlined, SyncOutlined, CreditCardOutlined, DollarOutlined, SettingOutlined, SearchOutlined, HomeOutlined, CoffeeOutlined, PieChartOutlined } from '@ant-design/icons';
import { useSelector } from 'react-redux';
import { request } from '@/request';
import useLanguage from '@/locale/useLanguage';
import { RootState } from '@/redux/store';

const { Option } = Select;
const { Meta } = Card;
const { TabPane } = Tabs;

interface POSProduct {
  _id: string;
  name: string;
  description?: string;
  price: number;
  sku?: string;
  trackStock: boolean;
  stockQuantity: number;
  availableQuantity: number;
  allowBackorder: boolean;
}

interface POSCategory {
  _id: string;
  name: string;
  color: string;
  icon: string;
  products: POSProduct[];
}

interface CartItem {
  product: POSProduct;
  quantity: number;
}

const POS = () => {
  const translate = useLanguage();
  const navigate = useNavigate();
  const { id } = useParams<{ id: string }>();

  const [pos, setPos] = useState<any>(null);
  const [menu, setMenu] = useState<POSCategory[]>([]);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [activeCategory, setActiveCategory] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [processing, setProcessing] = useState(false);
  const [tip, setTip] = useState(0);
  const [discount, setDiscount] = useState(0);
  const [customerName, setCustomerName] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('cash');
  const [notes, setNotes] = useState('');
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [showInitializeModal, setShowInitializeModal] = useState(false);
  const [initializeType, setInitializeType] = useState<'coffee_shop' | 'pizza'>('coffee_shop');

  const auth = useSelector((state: RootState) => state.auth);
  const token = auth?.token;

  // Fetch POS data on mount
  useEffect(() => {
    if (id) {
      fetchPOSData();
    }
  }, [id]);

  const fetchPOSData = async () => {
    if (!id) return;
    try {
      setLoading(true);
      const response = await request.get({ entity: `/pos/${id}/menu` });
      if (response.success) {
        const result = response.result as { pos: any; menu: POSCategory[] };
        setPos(result.pos);
        setMenu(result.menu);
        if (result.menu.length > 0 && !activeCategory) {
          setActiveCategory(result.menu[0]._id);
        }
      }
    } catch (error: any) {
      console.error('Failed to fetch POS data:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleInitialize = async () => {
    try {
      setProcessing(true);
      const response = await request.post({
        entity: `/pos/${id}/initialize-sample`,
        jsonData: { type: initializeType },
      });
      if (response.success) {
        setShowInitializeModal(false);
        fetchPOSData();
      }
    } catch (error: any) {
      console.error('Failed to initialize POS:', error);
    } finally {
      setProcessing(false);
    }
  };

  const addToCart = (product: POSProduct) => {
    setCart(prev => {
      const existing = prev.find(item => item.product._id === product._id);
      if (existing) {
        return prev.map(item =>
          item.product._id === product._id ? { ...item, quantity: item.quantity + 1 } : item
        );
      }
      return [...prev, { product, quantity: 1 }];
    });
  };

  const updateQuantity = (productId: string, quantity: number) => {
    if (quantity <= 0) {
      removeFromCart(productId);
      return;
    }
    setCart(prev => prev.map(item =>
      item.product._id === productId ? { ...item, quantity } : item
    ));
  };

  const removeFromCart = (productId: string) => {
    setCart(prev => prev.filter(item => item.product._id !== productId));
  };

  const clearCart = () => {
    setCart([]);
  };

  const calculateSubtotal = () => {
    return cart.reduce((sum, item) => sum + item.product.price * item.quantity, 0);
  };

  const calculateTax = () => {
    const taxRate = pos?.config?.taxRate || 0;
    return calculateSubtotal() * taxRate / 100;
  };

  const calculateTotal = () => {
    return calculateSubtotal() + calculateTax() + tip - discount;
  };

  const handleProcessSale = async () => {
    if (cart.length === 0) return;

    try {
      setProcessing(true);
      const items = cart.map(item => ({
        productId: item.product._id,
        quantity: item.quantity,
        price: item.product.price,
      }));

      const response = await request.post({
        entity: `/pos/${id}/process-sale`,
        jsonData: { items, paymentMethod, tip, discount, customer: customerName, notes },
      });

      if (response.success) {
        notification.success({ message: translate('sale_completed') || 'Sale completed successfully' });
        clearCart();
        setTip(0);
        setDiscount(0);
        setCustomerName('');
        setNotes('');
        setShowPaymentModal(false);
        // Navigate to the created invoice
        const result = response.result as { invoice?: { _id: string } } | null;
        const invoice = result?.invoice;
        if (invoice?._id) {
          navigate(`/invoice/read/${invoice._id}`);
        }
      } else {
        notification.error({ message: response.message || 'Sale failed' });
      }
    } catch (error: any) {
      console.error('Failed to process sale:', error);
    } finally {
      setProcessing(false);
    }
  };

  const formatCurrency = (amount: number) => {
    const currency = pos?.config?.currency || 'USD';
    return new Intl.NumberFormat('en-US', { style: 'currency', currency }).format(amount);
  };

  if (!pos) {
    return (
      <div style={{ padding: 24, textAlign: 'center' }}>
        <Spin size="large">{translate('loading')}</Spin>
      </div>
    );
  }

  const activeCategoryData = menu.find(c => c._id === activeCategory);

  return (
    <div className="pos-page" style={{ height: '100vh', display: 'flex', flexDirection: 'column', background: '#f5f5f5' }}>
      {/* Header */}
      <div style={{ background: '#fff', padding: '12px 24px', boxShadow: '0 1px 4px rgba(0,0,0,0.08)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', zIndex: 10 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          <Button type="text" icon={<HomeOutlined />} onClick={() => navigate('/')}>
            {translate('back_to_dashboard') || 'Dashboard'}
          </Button>
          <Divider type="vertical" />
          <h2 style={{ margin: 0, fontSize: 20, fontWeight: 600, color: pos.config?.type === 'pizza' ? '#e74c3c' : '#8B4513' }}>
            {pos.name}
          </h2>
          <Tag color={pos.config?.type === 'pizza' ? 'red' : 'orange'}>
            {pos.config?.type === 'pizza' ? '🍕 Pizza' : '☕ Coffee Shop'}
          </Tag>
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <Statistic title={translate('cart_items')} value={cart.reduce((s, i) => s + i.quantity, 0)} style={{ marginRight: 24 }} />
          <Statistic title={translate('subtotal')} value={formatCurrency(calculateSubtotal())} style={{ marginRight: 24 }} />
          <Button type="primary" size="large" icon={<ShoppingCartOutlined />} onClick={() => setShowPaymentModal(true)} disabled={cart.length === 0 || processing}>
            {translate('checkout')} ({cart.length})
          </Button>
        </div>
      </div>

      {/* Main Content */}
      <div style={{ flex: 1, display: 'flex', overflow: 'hidden' }}>
        {/* Menu Sidebar */}
        <div style={{ width: 320, background: '#fff', borderRight: '1px solid #f0f0f0', display: 'flex', flexDirection: 'column' }}>
          {/* Categories */}
          <div style={{ padding: 16, borderBottom: '1px solid #f0f0f0' }}>
            <h3 style={{ margin: '0 0 12px', fontSize: 14, fontWeight: 600, color: '#999', textTransform: 'uppercase' }}>
              {translate('categories')}
            </h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              {menu.map(category => (
                <Button
                  key={category._id}
                  type={activeCategory === category._id ? 'primary' : 'default'}
                  block
                  style={{ textAlign: 'left', justifyContent: 'flex-start', height: 44, borderRadius: 8 }}
                  onClick={() => setActiveCategory(category._id)}
                >
                  <span style={{ fontSize: 18, marginRight: 8 }}>{category.icon}</span>
                  <span style={{ flex: 1 }}>{category.name}</span>
                  <Badge count={category.products.length} style={{ marginLeft: 8 }} />
                </Button>
              ))}
            </div>
          </div>

          {/* Products */}
          <div style={{ flex: 1, overflow: 'auto', padding: 16 }}>
            {activeCategoryData ? (
              <>
                <div style={{ marginBottom: 12 }}>
                  <Input.Search
                    placeholder={translate('search_products')}
                    prefix={<SearchOutlined />}
                    style={{ width: '100%' }}
                    onChange={e => {
                      // Filter products - could add search state
                    }}
                  />
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 12 }}>
                  {activeCategoryData.products.map(product => (
                    <Card
                      key={product._id}
                      style={{ cursor: 'pointer', transition: 'all 0.2s', borderRadius: 12 }}
                      onClick={() => addToCart(product)}
                      cover={
                        <div style={{
                          height: 80,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          background: product.trackStock && product.availableQuantity <= 0 ? '#fff1f0' : 'transparent',
                          borderRadius: '12px 12px 0 0'
                        }}>
                          {product.trackStock && product.availableQuantity <= 0 ? (
                            <Tag color="red">Out of Stock</Tag>
                          ) : (
                            <span style={{ fontSize: 32 }}>{product.trackStock ? '📦' : '☕'}</span>
                          )}
                        </div>
                      }
                    >
                      <Meta
                        title={<div style={{ fontSize: 13, fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{product.name}</div>}
                        description={
                          <>
                            {product.description && <div style={{ fontSize: 11, color: '#999', marginBottom: 4 }}>{product.description}</div>}
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                              <span style={{ fontSize: 14, fontWeight: 600, color: pos.config?.type === 'pizza' ? '#e74c3c' : '#8B4513' }}>
                                {formatCurrency(product.price)}
                              </span>
                              {product.trackStock && (
                                <Badge
                                  status={product.availableQuantity <= 0 ? 'error' : product.availableQuantity <= (product as any).minStock ? 'warning' : 'success'}
                                  text={product.availableQuantity <= 0 ? 'Out' : `${product.availableQuantity} left`}
                                />
                              )}
                            </div>
                          </>
                        }
                      />
                    </Card>
                  ))}
                </div>
                {activeCategoryData.products.length === 0 && (
                  <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={translate('no_products_in_category')} style={{ padding: 48 }} />
                )}
              </>
            ) : (
              <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={translate('select_category')} style={{ padding: 48 }} />
            )}
          </div>
        </div>

        {/* Cart Panel */}
        <div style={{ width: 420, background: '#fff', borderLeft: '1px solid #f0f0f0', display: 'flex', flexDirection: 'column' }}>
          <div style={{ padding: 16, borderBottom: '1px solid #f0f0f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <h3 style={{ margin: 0, fontSize: 16, fontWeight: 600 }}>{translate('order')} ({cart.reduce((s, i) => s + i.quantity, 0)})</h3>
            {cart.length > 0 && (
              <Popconfirm title={translate('clear_cart_confirm')} onConfirm={clearCart} okText={translate('yes')} cancelText={translate('no')}>
                <Button type="text" icon={<DeleteOutlined />} danger size="small">
                  {translate('clear')}
                </Button>
              </Popconfirm>
            )}
          </div>

          <div style={{ flex: 1, overflow: 'auto', padding: 16 }}>
            {cart.length === 0 ? (
              <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={translate('cart_empty')} style={{ padding: 48 }} />
            ) : (
              <List
                itemLayout="horizontal"
                dataSource={cart}
                renderItem={item => (
                  <List.Item
                    style={{ padding: '8px 0', borderBottom: '1px solid #f5f5f5' }}
                    actions={[
                      <Button.Group key="quantity" size="small" style={{ display: 'flex', gap: 0 }}>
                        <Button icon={<DeleteOutlined />} onClick={() => updateQuantity(item.product._id, item.quantity - 1)} />
                        <Button disabled style={{ minWidth: 40, textAlign: 'center' }}>{item.quantity}</Button>
                        <Button icon={<PlusOutlined />} onClick={() => updateQuantity(item.product._id, item.quantity + 1)} />
                      </Button.Group>,
                      <Button key="remove" type="text" danger icon={<DeleteOutlined />} onClick={() => removeFromCart(item.product._id)} size="small" />
                    ]}
                  >
                    <List.Item.Meta
                      avatar={<Avatar style={{ background: item.product.trackStock && item.product.availableQuantity <= 0 ? '#fff1f0' : '#f5f5f5' }}>{item.product.trackStock ? '📦' : '☕'}</Avatar>}
                      title={<div style={{ fontSize: 13, fontWeight: 500 }}>{item.product.name}</div>}
                      description={
                        <div style={{ fontSize: 12 }}>
                          <div>{formatCurrency(item.product.price)} × {item.quantity}</div>
                          <div style={{ fontWeight: 600, color: pos.config?.type === 'pizza' ? '#e74c3c' : '#8B4513' }}>
                            {formatCurrency(item.product.price * item.quantity)}
                          </div>
                        </div>
                      }
                    />
                  </List.Item>
                )}
              />
            )}
          </div>

          {/* Order Summary */}
          <div style={{ padding: 16, borderTop: '1px solid #f0f0f0', background: '#fafafa' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
              <span>{translate('subtotal')}</span>
              <span>{formatCurrency(calculateSubtotal())}</span>
            </div>
            {calculateTax() > 0 && (
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
                <span>{translate('tax')} ({pos.config?.taxRate}%)</span>
                <span>{formatCurrency(calculateTax())}</span>
              </div>
            )}
            {tip > 0 && (
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
                <span>{translate('tip')}</span>
                <span>{formatCurrency(tip)}</span>
              </div>
            )}
            {discount > 0 && (
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8, color: '#52c41a' }}>
                <span>{translate('discount')}</span>
                <span>-{formatCurrency(discount)}</span>
              </div>
            )}
            <Divider />
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 18, fontWeight: 600, marginTop: 8, color: pos.config?.type === 'pizza' ? '#e74c3c' : '#8B4513' }}>
              <span>{translate('total')}</span>
              <span>{formatCurrency(calculateTotal())}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Payment Modal */}
      <Modal
        title={translate('checkout')}
        open={showPaymentModal}
        onCancel={() => setShowPaymentModal(false)}
        footer={null}
        width={500}
        centered
      >
        <Form layout="vertical" style={{ padding: 8 }}>
          <Form.Item label={translate('customer_name')} name="customerName">
            <Input
              placeholder={translate('walk_in_customer')}
              value={customerName}
              onChange={e => setCustomerName(e.target.value)}
            />
          </Form.Item>

          <Form.Item label={translate('payment_method')} name="paymentMethod">
            <Select value={paymentMethod} onChange={setPaymentMethod} style={{ width: '100%' }}>
              <Option value="cash"><CreditCardOutlined /> {translate('cash')}</Option>
              <Option value="card"><CreditCardOutlined /> {translate('card')}</Option>
              <Option value="mobile"><DollarOutlined /> {translate('mobile_payment')}</Option>
              <Option value="other">{translate('other')}</Option>
            </Select>
          </Form.Item>

          <Form.Item label={translate('tip')} name="tip">
            <Space direction="vertical" style={{ width: '100%' }}>
              <InputNumber
                min={0}
                step={0.5}
                value={tip}
                onChange={(val) => setTip(val ?? 0)}
                style={{ width: '100%' }}
                addonAfter={pos.config?.currency || 'USD'}
              />
              {pos.config?.enableTips && pos.config?.tipPercentages && (
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  {pos.config.tipPercentages.map((p: number) => (
                    <Button key={p} type="text" size="small" onClick={() => setTip(Math.round(calculateSubtotal() * p / 100 * 100) / 100)}>
                      {p}% ({formatCurrency(Math.round(calculateSubtotal() * p / 100 * 100) / 100)})
                    </Button>
                  ))}
                </div>
              )}
            </Space>
          </Form.Item>

          <Form.Item label={translate('discount')} name="discount">
            <InputNumber
              min={0}
              max={calculateSubtotal()}
              step={0.5}
              value={discount}
              onChange={(val) => setDiscount(val ?? 0)}
              style={{ width: '100%' }}
              addonAfter={pos.config?.currency || 'USD'}
            />
          </Form.Item>

          <Form.Item label={translate('notes')} name="notes">
            <Input.TextArea rows={2} placeholder={translate('order_notes')} value={notes} onChange={e => setNotes(e.target.value)} />
          </Form.Item>

          <div style={{ marginTop: 16, paddingTop: 16, borderTop: '1px solid #f0f0f0' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 18, fontWeight: 600, marginBottom: 16, color: pos.config?.type === 'pizza' ? '#e74c3c' : '#8B4513' }}>
              <span>{translate('total')}</span>
              <span>{formatCurrency(calculateTotal())}</span>
            </div>
            <Button
              type="primary"
              block
              size="large"
              icon={<ShoppingCartOutlined />}
              onClick={handleProcessSale}
              loading={processing}
              disabled={cart.length === 0}
            >
              {translate('complete_sale')} - {formatCurrency(calculateTotal())}
            </Button>
          </div>
        </Form>
      </Modal>

      {/* Initialize Modal */}
      <Modal
        title={translate('initialize_pos')}
        open={showInitializeModal}
        onCancel={() => setShowInitializeModal(false)}
        footer={null}
        width={400}
        centered
      >
        <div style={{ padding: 8 }}>
          <Alert message={translate('initialize_pos_warning')} type="warning" showIcon />
          <Divider style={{ margin: '16 0' }} />
          <Space direction="vertical" style={{ width: '100%' }}>
            <Button
              type={initializeType === 'coffee_shop' ? 'primary' : 'default'}
              block
              icon={<CoffeeOutlined />}
              onClick={() => setInitializeType('coffee_shop')}
            >
              ☕ {translate('coffee_shop')} - {translate('initialize_sample_data')}
            </Button>
            <Button
              type={initializeType === 'pizza' ? 'primary' : 'default'}
              block
              icon={<PieChartOutlined />}
              onClick={() => setInitializeType('pizza')}
            >
              🍕 {translate('pizza_restaurant')} - {translate('initialize_sample_data')}
            </Button>
          </Space>
          <Divider style={{ margin: '16 0' }} />
          <Button type="primary" block icon={<SyncOutlined />} onClick={handleInitialize} loading={processing}>
            {translate('initialize')}
          </Button>
        </div>
      </Modal>
    </div>
  );
};

export default POS;