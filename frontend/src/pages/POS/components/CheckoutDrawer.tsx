import React, { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Button,
  Col,
  Divider,
  Drawer,
  Input,
  InputNumber,
  Row,
  Segmented,
  Select,
  Space,
  Tag,
  Typography,
  message,
} from 'antd';
import {
  BankOutlined,
  CreditCardOutlined,
  DollarOutlined,
  MobileOutlined,
  SearchOutlined,
  SplitCellsOutlined,
  StarOutlined,
} from '@ant-design/icons';
import type { CartItem, MediaKind, PosLoyalty, PosTable, SalePaymentLine } from '../types';
import type { CartTotals } from '../utils';
import { formatMoney, modifierSummary } from '../utils';

const { Text, Title } = Typography;

interface CheckoutDrawerProps {
  open: boolean;
  onClose: () => void;
  media: MediaKind;
  currency: string;
  cart: CartItem[];
  totals: CartTotals;
  orderType: 'dine_in' | 'takeaway' | 'delivery';
  onChangeOrderType: (type: 'dine_in' | 'takeaway' | 'delivery') => void;
  tables: PosTable[];
  tableId?: string;
  onChangeTable: (tableId?: string) => void;
  tip: number;
  onChangeTip: (tip: number) => void;
  tipPercentages?: number[];
  discount: number;
  onChangeDiscount: (discount: number) => void;
  customerName: string;
  onChangeCustomerName: (value: string) => void;
  customerPhone: string;
  onChangeCustomerPhone: (value: string) => void;
  notes: string;
  onChangeNotes: (value: string) => void;
  loyalty: PosLoyalty | null;
  onLookupLoyalty: (query: string) => void;
  onClearLoyalty: () => void;
  onConfirm: (payment: { method: string; payments: SalePaymentLine[]; cashTendered: number }) => void;
  processing?: boolean;
}

const PAYMENT_METHODS = [
  { value: 'cash', label: 'Cash', icon: <DollarOutlined /> },
  { value: 'card', label: 'Card', icon: <CreditCardOutlined /> },
  { value: 'mobile', label: 'Mobile / QR', icon: <MobileOutlined /> },
  { value: 'other', label: 'Other', icon: <BankOutlined /> },
];

const CheckoutDrawer: React.FC<CheckoutDrawerProps> = ({
  open,
  onClose,
  media,
  currency,
  cart,
  totals,
  orderType,
  onChangeOrderType,
  tables,
  tableId,
  onChangeTable,
  tip,
  onChangeTip,
  tipPercentages = [10, 15, 20],
  discount,
  onChangeDiscount,
  customerName,
  onChangeCustomerName,
  customerPhone,
  onChangeCustomerPhone,
  notes,
  onChangeNotes,
  loyalty,
  onLookupLoyalty,
  onClearLoyalty,
  onConfirm,
  processing,
}) => {
  const [method, setMethod] = useState('cash');
  const [cashTendered, setCashTendered] = useState<number>(0);
  const [splitEnabled, setSplitEnabled] = useState(false);
  const [splitLines, setSplitLines] = useState<SalePaymentLine[]>([
    { method: 'cash', amount: 0 },
    { method: 'card', amount: 0 },
  ]);
  const [lookup, setLookup] = useState('');

  useEffect(() => {
    if (open) {
      setCashTendered(totals.total);
      setMethod('cash');
      setSplitEnabled(false);
      setSplitLines([
        { method: 'cash', amount: 0 },
        { method: 'card', amount: 0 },
      ]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const change = useMemo(() => {
    if (method !== 'cash') return 0;
    return Math.max(0, Math.round((cashTendered - totals.total + Number.EPSILON) * 100) / 100);
  }, [cashTendered, totals.total, method]);

  const splitTotal = splitLines.reduce((sum, line) => sum + (Number(line.amount) || 0), 0);
  const splitRemaining = Math.round((totals.total - splitTotal + Number.EPSILON) * 100) / 100;

  const quickTenders = useMemo(() => {
    const total = totals.total;
    const candidates = [total, Math.ceil(total / 5) * 5, Math.ceil(total / 10) * 10, Math.ceil(total / 20) * 20, Math.ceil(total / 50) * 50];
    return Array.from(new Set(candidates.map((v) => Math.round(v * 100) / 100)));
  }, [totals.total]);

  const canConfirm = useMemo(() => {
    if (cart.length === 0) return false;
    if (splitEnabled) return splitTotal > 0;
    if (method === 'cash') return cashTendered >= totals.total - 0.001;
    return true;
  }, [cart.length, splitEnabled, splitTotal, method, cashTendered, totals.total]);

  const handleConfirm = () => {
    if (!canConfirm) {
      message.warning('Payment amount is not enough to settle the order.');
      return;
    }
    const payments: SalePaymentLine[] = splitEnabled
      ? splitLines.filter((line) => Number(line.amount) > 0).map((line) => ({ ...line, amount: Number(line.amount) }))
      : [{ method: method as SalePaymentLine['method'], amount: totals.total }];
    onConfirm({ method, payments, cashTendered });
  };

  const updateSplit = (index: number, patch: Partial<SalePaymentLine>) => {
    setSplitLines((prev) => prev.map((line, i) => (i === index ? { ...line, ...patch } : line)));
  };

  const content = (
    <Row gutter={24}>
      <Col xs={24} lg={11}>
        <Title level={5}>Order details</Title>
        <Segmented
          block
          value={orderType}
          onChange={(value) => onChangeOrderType(value as 'dine_in' | 'takeaway' | 'delivery')}
          options={[
            { label: 'Dine-in', value: 'dine_in' },
            { label: 'Takeaway', value: 'takeaway' },
            { label: 'Delivery', value: 'delivery' },
          ]}
        />
        {orderType === 'dine_in' && (
          <Select
            style={{ width: '100%', marginTop: 10 }}
            placeholder="Select table"
            value={tableId}
            onChange={onChangeTable}
            allowClear
            options={tables.map((table) => ({
              value: table._id,
              label: `${table.name}${table.seats ? ` · ${table.seats} seats` : ''} (${table.status})`,
            }))}
          />
        )}

        <Divider style={{ margin: '16px 0' }} />

        <Title level={5}>Customer</Title>
        <Space.Compact style={{ width: '100%' }}>
          <Input
            placeholder="Phone or name"
            value={lookup}
            onChange={(event) => setLookup(event.target.value)}
            onPressEnter={() => lookup && onLookupLoyalty(lookup)}
            prefix={<SearchOutlined />}
          />
          <Button type="primary" onClick={() => lookup && onLookupLoyalty(lookup)}>
            Find
          </Button>
        </Space.Compact>
        {loyalty ? (
          <div style={{ marginTop: 10, padding: 10, background: '#fff7e6', borderRadius: 8 }}>
            <Space style={{ justifyContent: 'space-between', width: '100%' }}>
              <Text strong>
                <StarOutlined /> {loyalty.name || 'Customer'}
              </Text>
              <Button size="large" type="link" onClick={onClearLoyalty}>
                Clear
              </Button>
            </Space>
            <div style={{ fontSize: 12 }}>
              {loyalty.phone} · {loyalty.stamps || 0}/{loyalty.rewardThreshold || 9} stamps
              {loyalty.rewardsAvailable ? <Tag color="gold" style={{ marginLeft: 6 }}>{loyalty.rewardsAvailable} reward</Tag> : null}
            </div>
            {loyalty.favoriteItems && loyalty.favoriteItems.length > 0 && (
              <div style={{ fontSize: 11, color: '#8c8c8c', marginTop: 4 }}>
                Usuals: {loyalty.favoriteItems.slice(0, 4).join(', ')}
              </div>
            )}
          </div>
        ) : null}
        <Input
          style={{ marginTop: 10 }}
          placeholder="Customer name"
          value={customerName}
          onChange={(event) => onChangeCustomerName(event.target.value)}
        />
        <Input
          style={{ marginTop: 8 }}
          placeholder="Customer phone"
          value={customerPhone}
          onChange={(event) => onChangeCustomerPhone(event.target.value)}
        />

        <Divider style={{ margin: '16px 0' }} />
        <Input.TextArea rows={2} placeholder="Order notes" value={notes} onChange={(event) => onChangeNotes(event.target.value)} />

        <Divider style={{ margin: '16px 0' }} />
        <Text strong>Items ({cart.length})</Text>
        <div style={{ maxHeight: 220, overflow: 'auto', marginTop: 8 }}>
          {cart.map((item) => (
            <div key={item.key} style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0', borderBottom: '1px dashed #f0f0f0' }}>
              <div style={{ minWidth: 0 }}>
                <Text style={{ fontSize: 13 }}>
                  {item.quantity} × {item.product.name}
                </Text>
                {item.modifiers.length > 0 && <div style={{ fontSize: 11, color: '#8c8c8c' }}>{modifierSummary(item)}</div>}
              </div>
              <Text strong style={{ fontSize: 13 }}>
                {formatMoney(item.unitPrice * item.quantity, currency)}
              </Text>
            </div>
          ))}
        </div>
      </Col>

      <Col xs={24} lg={13}>
        <div style={{ background: '#f7f9ff', borderRadius: 12, padding: 16 }}>
          <Line label="Subtotal" value={formatMoney(totals.subTotal, currency)} />
          {totals.serviceCharge > 0 && <Line label="Service charge" value={formatMoney(totals.serviceCharge, currency)} />}
          {totals.tax > 0 && <Line label="Tax" value={formatMoney(totals.tax, currency)} />}
          <Line label="Discount" value={`-${formatMoney(totals.discount, currency)}`} />
          <Line label="Tip" value={formatMoney(totals.tip, currency)} />
          <Divider style={{ margin: '8px 0' }} />
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <Text strong style={{ fontSize: 16 }}>
              Amount due
            </Text>
            <Text strong style={{ fontSize: 24, color: '#165DFF' }}>
              {formatMoney(totals.total, currency)}
            </Text>
          </div>
        </div>

        <div style={{ marginTop: 16 }}>
          <Text strong>Tip</Text>
          <Space wrap style={{ marginTop: 6 }}>
            <Button size="large" onClick={() => onChangeTip(0)} type={tip === 0 ? 'primary' : 'default'}>
              No tip
            </Button>
            {tipPercentages.map((percent) => {
              const amount = Math.round(((totals.subTotal * percent) / 100) * 100) / 100;
              return (
                <Button key={percent} size="large" onClick={() => onChangeTip(amount)} type={Math.abs(tip - amount) < 0.01 ? 'primary' : 'default'}>
                  {percent}% · {formatMoney(amount, currency)}
                </Button>
              );
            })}
            <InputNumber
              min={0}
              size="large"
              value={tip}
              onChange={(value) => onChangeTip(Number(value) || 0)}
              addonAfter={currency}
              style={{ width: 150 }}
            />
          </Space>
        </div>

        <div style={{ marginTop: 12 }}>
          <Text strong>Discount</Text>
          <InputNumber
            min={0}
            max={totals.subTotal}
            value={discount}
            onChange={(value) => onChangeDiscount(Number(value) || 0)}
            addonAfter={currency}
            style={{ width: '100%', marginTop: 6 }}
          />
        </div>

        <Divider style={{ margin: '16px 0' }} />
        <Space style={{ justifyContent: 'space-between', width: '100%' }}>
          <Text strong>Payment</Text>
          <Button
            size="large"
            icon={<SplitCellsOutlined />}
            type={splitEnabled ? 'primary' : 'default'}
            onClick={() => setSplitEnabled((value) => !value)}
          >
            Split
          </Button>
        </Space>

        {!splitEnabled ? (
          <>
            <Row gutter={[8, 8]} style={{ marginTop: 8 }}>
              {PAYMENT_METHODS.map((entry) => (
                <Col span={12} key={entry.value}>
                  <Button
                    block
                    size="large"
                    icon={entry.icon}
                    type={method === entry.value ? 'primary' : 'default'}
                    onClick={() => setMethod(entry.value)}
                  >
                    {entry.label}
                  </Button>
                </Col>
              ))}
            </Row>

            {method === 'cash' && (
              <div style={{ marginTop: 12 }}>
                <Text strong>Cash tendered</Text>
                <InputNumber
                  min={0}
                  value={cashTendered}
                  onChange={(value) => setCashTendered(Number(value) || 0)}
                  style={{ width: '100%', marginTop: 6 }}
                  addonAfter={currency}
                />
                <Space wrap style={{ marginTop: 8 }}>
                  {quickTenders.map((amount) => (
                    <Button key={amount} size="large" onClick={() => setCashTendered(amount)}>
                      {formatMoney(amount, currency)}
                    </Button>
                  ))}
                  <Button size="large" onClick={() => setCashTendered(totals.subTotal)}>
                    Exact
                  </Button>
                </Space>
                <div style={{ marginTop: 8, display: 'flex', justifyContent: 'space-between' }}>
                  <Text>Change</Text>
                  <Text strong style={{ color: '#52c41a' }}>
                    {formatMoney(change, currency)}
                  </Text>
                </div>
              </div>
            )}
          </>
        ) : (
          <div style={{ marginTop: 8 }}>
            {splitLines.map((line, index) => (
              <Space.Compact key={index} style={{ width: '100%', marginBottom: 8 }}>
                <Select
                  value={line.method}
                  style={{ width: 130 }}
                  onChange={(value) => updateSplit(index, { method: value as SalePaymentLine['method'] })}
                  options={PAYMENT_METHODS.map((entry) => ({ value: entry.value, label: entry.label }))}
                />
                <InputNumber
                  min={0}
                  style={{ flex: 1 }}
                  value={line.amount}
                  onChange={(value) => updateSplit(index, { amount: Number(value) || 0 })}
                  addonAfter={currency}
                />
              </Space.Compact>
            ))}
            <Space>
              <Button size="large" onClick={() => setSplitLines((prev) => [...prev, { method: 'cash', amount: 0 }])}>
                + Add payer
              </Button>
              <Button size="large" onClick={() => setSplitLines((prev) => prev.slice(0, Math.max(1, prev.length - 1)))}>
                − Remove
              </Button>
            </Space>
            <div style={{ marginTop: 8, display: 'flex', justifyContent: 'space-between' }}>
              <Text>Remaining</Text>
              <Text strong style={{ color: splitRemaining > 0 ? '#fa8c16' : '#52c41a' }}>
                {formatMoney(splitRemaining, currency)}
              </Text>
            </div>
          </div>
        )}

        {splitEnabled && splitTotal < totals.total - 0.001 && (
          <Alert style={{ marginTop: 10 }} type="warning" showIcon message="Partial payment — the order will be saved as partially paid." />
        )}

        <Button
          type="primary"
          size="large"
          block
          style={{ marginTop: 16, height: 52, fontSize: 18 }}
          loading={processing}
          disabled={!canConfirm}
          onClick={handleConfirm}
        >
          Confirm {formatMoney(splitEnabled ? splitTotal || totals.total : totals.total, currency)}
        </Button>
      </Col>
    </Row>
  );

  return (
    <Drawer
      title="Checkout & settlement"
      placement="right"
      open={open}
      onClose={onClose}
      width={media === 'desktop' ? 980 : '100%'}
      destroyOnHidden={false}
      styles={{ body: { paddingBottom: 24 } }}
    >
      {content}
    </Drawer>
  );
};

const Line: React.FC<{ label: string; value: string }> = ({ label, value }) => (
  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, marginBottom: 4 }}>
    <Text type="secondary">{label}</Text>
    <span>{value}</span>
  </div>
);

export default CheckoutDrawer;
