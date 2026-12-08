import React from 'react';
import { Button, Divider, Empty, List, Popconfirm, Space, Tag, Typography } from 'antd';
import {
  DeleteOutlined,
  EditOutlined,
  MinusOutlined,
  PlusOutlined,
  ReloadOutlined,
  ShoppingCartOutlined,
  PauseCircleOutlined,
  ThunderboltOutlined,
} from '@ant-design/icons';
import type { CartItem, PosLoyalty } from '../types';
import type { CartTotals } from '../utils';
import { cartCount, formatMoney, modifierSummary, orderTypeLabel } from '../utils';

const { Text } = Typography;

interface CartPanelProps {
  cart: CartItem[];
  totals: CartTotals;
  currency: string;
  orderType: string;
  tableLabel?: string;
  loyalty?: PosLoyalty | null;
  onInc: (item: CartItem) => void;
  onDec: (item: CartItem) => void;
  onRemove: (item: CartItem) => void;
  onEdit: (item: CartItem) => void;
  onClear: () => void;
  onCheckout: () => void;
  onHold?: () => void;
  onSendToKitchen?: () => void;
  sentToKitchen?: boolean;
  onUnsend?: () => void;
  processing?: boolean;
  compact?: boolean;
}

const CartPanel: React.FC<CartPanelProps> = ({
  cart,
  totals,
  currency,
  orderType,
  tableLabel,
  loyalty,
  onInc,
  onDec,
  onRemove,
  onEdit,
  onClear,
  onCheckout,
  onHold,
  onSendToKitchen,
  sentToKitchen,
  onUnsend,
  processing,
  compact,
}) => {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', background: '#fff' }}>
      <div
        style={{
          padding: '12px 16px',
          borderBottom: '1px solid #f0f0f0',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
        }}
      >
        <div>
          <Text strong style={{ fontSize: 15 }}>
            Order · {cartCount(cart)}
          </Text>
          <div style={{ fontSize: 12, color: '#8c8c8c' }}>
            {orderTypeLabel(orderType)}
            {tableLabel ? ` · ${tableLabel}` : ''}
          </div>
        </div>
        {cart.length > 0 && (
          <Popconfirm title="Clear the whole cart?" onConfirm={onClear} okText="Yes" cancelText="No">
            <Button type="text" danger size="large" icon={<DeleteOutlined />}>
              Clear
            </Button>
          </Popconfirm>
        )}
      </div>

      {loyalty && (loyalty.stamps || loyalty.rewardsAvailable) ? (
        <div style={{ padding: '8px 16px', background: '#fff7e6', borderBottom: '1px solid #ffe7ba', fontSize: 12 }}>
          ⭐ {loyalty.name || 'Customer'} · {loyalty.stamps || 0}/{loyalty.rewardThreshold || 9} stamps
          {loyalty.rewardsAvailable ? (
            <Tag color="gold" style={{ marginLeft: 8 }}>
              {loyalty.rewardsAvailable} reward(s)
            </Tag>
          ) : null}
        </div>
      ) : null}

      {sentToKitchen ? (
        <div style={{ padding: '8px 16px', background: '#e6f4ff', borderBottom: '1px solid #91caff', fontSize: 12, color: '#0958d9' }}>
          🔥 Sent to kitchen — settle when ready. Start a new order to edit items.
        </div>
      ) : null}

      <div style={{ flex: 1, overflow: 'auto', padding: compact ? 8 : 12 }}>
        {cart.length === 0 ? (
          <Empty
            image={Empty.PRESENTED_IMAGE_SIMPLE}
            description="Cart is empty. Tap a product to add."
            style={{ marginTop: 40 }}
          />
        ) : (
          <List
            dataSource={cart}
            renderItem={(item) => (
              <List.Item
                key={item.key}
                style={{ padding: '8px 4px', alignItems: 'flex-start' }}
                actions={[
                  <Button
                    key="edit"
                    type="text"
                    size="large"
                    icon={<EditOutlined />}
                    onClick={() => onEdit(item)}
                  />,
                  <Button
                    key="remove"
                    type="text"
                    size="large"
                    danger
                    icon={<DeleteOutlined />}
                    onClick={() => onRemove(item)}
                  />,
                ]}
              >
                <div style={{ flex: 1, minWidth: 0 }}>
                  <Text strong style={{ fontSize: 13 }} ellipsis>
                    {item.product.name}
                  </Text>
                  {item.modifiers.length > 0 && (
                    <div style={{ fontSize: 11, color: '#8c8c8c' }}>{modifierSummary(item)}</div>
                  )}
                  {item.note ? <div style={{ fontSize: 11, color: '#fa8c16' }}>📝 {item.note}</div> : null}
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 4 }}>
                    <Button size="large" style={{ width: 48, height: 48 }} icon={<MinusOutlined />} onClick={() => onDec(item)} />
                    <span style={{ minWidth: 22, textAlign: 'center', fontWeight: 600 }}>{item.quantity}</span>
                    <Button size="large" style={{ width: 48, height: 48 }} icon={<PlusOutlined />} onClick={() => onInc(item)} />
                    <Text type="secondary" style={{ fontSize: 11, marginLeft: 4 }}>
                      × {formatMoney(item.unitPrice, currency)}
                    </Text>
                  </div>
                </div>
                <Text strong style={{ color: '#165DFF' }}>
                  {formatMoney(item.unitPrice * item.quantity, currency)}
                </Text>
              </List.Item>
            )}
          />
        )}
      </div>

      <div style={{ padding: compact ? 12 : 16, borderTop: '1px solid #f0f0f0', background: '#fafafa' }}>
        <SummaryRow label="Subtotal" value={formatMoney(totals.subTotal, currency)} />
        {totals.serviceCharge > 0 && (
          <SummaryRow label="Service charge" value={formatMoney(totals.serviceCharge, currency)} />
        )}
        {totals.tax > 0 && <SummaryRow label="Tax" value={formatMoney(totals.tax, currency)} />}
        {totals.discount > 0 && (
          <SummaryRow label="Discount" value={`-${formatMoney(totals.discount, currency)}`} green />
        )}
        {totals.tip > 0 && <SummaryRow label="Tip" value={formatMoney(totals.tip, currency)} />}
        <Divider style={{ margin: '8px 0' }} />
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <Text strong style={{ fontSize: 16 }}>
            Total
          </Text>
          <Text strong style={{ fontSize: 20, color: '#165DFF' }}>
            {formatMoney(totals.total, currency)}
          </Text>
        </div>

        <Space direction="vertical" style={{ width: '100%', marginTop: 12 }}>
          <Button
            type="primary"
            size="large"
            block
            icon={<ShoppingCartOutlined />}
            disabled={cart.length === 0}
            loading={processing}
            onClick={onCheckout}
          >
            Charge {formatMoney(totals.total, currency)}
          </Button>
          {onSendToKitchen && (
            <Button
              block
              icon={<ThunderboltOutlined />}
              disabled={cart.length === 0 || sentToKitchen}
              onClick={onSendToKitchen}
            >
              {sentToKitchen ? 'Already in kitchen' : 'Send to kitchen'}
            </Button>
          )}
          {sentToKitchen && onUnsend && (
            <Button
              block
              icon={<ReloadOutlined />}
              disabled={cart.length === 0}
              onClick={onUnsend}
            >
              Unsend ticket (keep editing)
            </Button>
          )}
          {onHold && (
            <Button
              block
              icon={<PauseCircleOutlined />}
              disabled={cart.length === 0 || sentToKitchen}
              onClick={onHold}
            >
              Hold / park order
            </Button>
          )}
        </Space>
      </div>
    </div>
  );
};

const SummaryRow: React.FC<{ label: string; value: string; green?: boolean }> = ({ label, value, green }) => (
  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, marginBottom: 4 }}>
    <Text type="secondary">{label}</Text>
    <span style={{ color: green ? '#52c41a' : undefined }}>{value}</span>
  </div>
);

export default CartPanel;
