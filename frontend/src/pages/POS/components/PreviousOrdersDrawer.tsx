import React from 'react';
import {
  Button,
  Card,
  Drawer,
  Empty,
  Popconfirm,
  Segmented,
  Space,
  Tabs,
  Tag,
  Typography,
} from 'antd';
import {
  CarOutlined,
  ClockCircleOutlined,
  CoffeeOutlined,
  DeleteOutlined,
  EyeOutlined,
  PlayCircleOutlined,
  ReloadOutlined,
  ShopOutlined,
} from '@ant-design/icons';
import type { PosOrder } from '../types';
import { formatMoney, orderTypeLabel } from '../utils';

const { Text } = Typography;

interface PreviousOrdersDrawerProps {
  open: boolean;
  orders: PosOrder[];
  currency: string;
  onClose: () => void;
  onView: (order: PosOrder) => void;
  onEdit: (order: PosOrder) => void;
  onCancel: (order: PosOrder) => void;
  onResume: (order: PosOrder) => void;
  activeKey?: string;
  onChangeTab?: (key: string) => void;
}

const STATUS_CONFIG: Record<string, { color: string; label: string }> = {
  completed: { color: '#52c41a', label: 'Completed' },
  served: { color: '#1677ff', label: 'Served' },
  ready: { color: '#fa8c16', label: 'Ready' },
  held: { color: '#8c8c8c', label: 'Held' },
  open: { color: '#1677ff', label: 'Open' },
  cancelled: { color: '#ff4d4f', label: 'Cancelled' },
  preparing: { color: '#faad14', label: 'Preparing' },
};

function orderTypeIcon(type?: string) {
  switch (type) {
    case 'dine_in':
      return <CoffeeOutlined />;
    case 'takeaway':
      return <ShopOutlined />;
    case 'delivery':
      return <CarOutlined />;
    default:
      return <ClockCircleOutlined />;
  }
}

function timeAgo(created?: string): string {
  if (!created) return '—';
  const minutes = Math.floor((Date.now() - new Date(created).getTime()) / 60000);
  if (minutes < 1) return 'Just now';
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.floor(hours / 24);
  return `${days} d ago`;
}

const PreviousOrdersDrawer: React.FC<PreviousOrdersDrawerProps> = ({
  open,
  orders,
  currency,
  onClose,
  onView,
  onEdit,
  onCancel,
  onResume,
  activeKey,
  onChangeTab,
}) => {
  const held = orders.filter((o) => o.status === 'held' || o.status === 'open' || o.status === 'preparing');
  const history = orders.filter(
    (o) => o.status === 'completed' || o.status === 'served' || o.status === 'ready' || o.status === 'cancelled'
  );

  const totalSales = history
    .filter((o) => o.status !== 'cancelled')
    .reduce((sum, o) => sum + (Number(o.total) || 0), 0);
  const avgTicket = history.filter((o) => o.status !== 'cancelled').length
    ? totalSales / history.filter((o) => o.status !== 'cancelled').length
    : 0;

  const renderOrderCard = (order: PosOrder, isHistory: boolean) => {
    const status = STATUS_CONFIG[order.status || 'open'] || STATUS_CONFIG.open;
    const items = order.items || [];
    const itemPreview = items.slice(0, 3).map((i) => `${i.quantity}× ${i.itemName}`).join(', ');
    const moreCount = Math.max(0, items.length - 3);
    const canAct = order.status !== 'cancelled' && order.status !== 'completed';

    return (
      <Card
        key={order._id}
        size="small"
        style={{
          marginBottom: 12,
          borderRadius: 12,
          border: '1px solid #eef0f4',
          boxShadow: '0 1px 2px rgba(0,0,0,0.03)',
        }}
        bodyStyle={{ padding: 14 }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12 }}>
          <div style={{ minWidth: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <Text strong style={{ fontSize: 16 }}>
                #{order.orderNumber ?? '—'}
              </Text>
              <Tag
                style={{ margin: 0, borderRadius: 999, padding: '0 10px' }}
                color="default"
                icon={orderTypeIcon(order.orderType)}
              >
                {orderTypeLabel(order.orderType || '')}
              </Tag>
              {typeof order.table === 'object' && order.table?.name ? (
                <Tag style={{ margin: 0, borderRadius: 999 }}>Table {order.table.name}</Tag>
              ) : null}
            </div>

            <div style={{ marginTop: 6, fontSize: 12, color: '#8c8c8c' }}>
              {order.customer?.name || 'Walk-in'}
              {order.customer?.phone ? ` · ${order.customer.phone}` : ''}
              {' · '}
              {order.created ? new Date(order.created).toLocaleString() : '—'}
              {' · '}
              {timeAgo(order.created)}
            </div>

            <div style={{ marginTop: 8, fontSize: 13, color: '#595959', lineHeight: 1.5 }}>
              <Text type="secondary">{items.length} item{items.length === 1 ? '' : 's'}:</Text>{' '}
              <span style={{ color: '#262626' }}>{itemPreview || '—'}</span>
              {moreCount > 0 ? <Text type="secondary"> +{moreCount} more</Text> : null}
            </div>
          </div>

          <div style={{ textAlign: 'right', flexShrink: 0 }}>
            <Tag
              style={{ margin: 0, borderRadius: 999, border: 'none', color: '#fff', background: status.color }}
            >
              {status.label}
            </Tag>
            <div style={{ marginTop: 10, fontSize: 20, fontWeight: 700, color: '#111' }}>
              {formatMoney(Number(order.total) || 0, currency)}
            </div>
            <div style={{ fontSize: 11, color: '#8c8c8c', marginTop: 2, textTransform: 'capitalize' }}>
              {order.paymentStatus || 'unpaid'}
            </div>
          </div>
        </div>

        <div style={{ marginTop: 12, paddingTop: 12, borderTop: '1px solid #f5f5f5', display: 'flex', gap: 8, justifyContent: 'flex-end', flexWrap: 'wrap' }}>
          {!isHistory ? (
            <Button
              type="primary"
              icon={<PlayCircleOutlined />}
              onClick={() => onResume(order)}
            >
              Resume
            </Button>
          ) : (
            <>
              <Button icon={<EyeOutlined />} onClick={() => onView(order)}>
                View details
              </Button>
              <Button
                icon={<ReloadOutlined />}
                disabled={!canAct}
                onClick={() => onEdit(order)}
              >
                Edit
              </Button>
            </>
          )}
          <Popconfirm
            title="Cancel this order?"
            description="This will mark the order as cancelled."
            onConfirm={() => onCancel(order)}
            okText="Yes, cancel"
            cancelText="No"
            disabled={order.status === 'cancelled'}
          >
            <Button danger icon={<DeleteOutlined />} disabled={order.status === 'cancelled'}>
              Cancel
            </Button>
          </Popconfirm>
        </div>
      </Card>
    );
  };

  return (
    <Drawer
      title={
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
          <span style={{ fontSize: 18, fontWeight: 600 }}>Orders</span>
          <Text type="secondary" style={{ fontSize: 12, fontWeight: 400 }}>
            {orders.length} total
          </Text>
        </div>
      }
      placement="right"
      open={open}
      onClose={onClose}
      width={620}
      styles={{ body: { padding: '12px 16px 16px', background: '#fafafa' }, header: { borderBottom: '1px solid #f0f0f0' } }}
    >
      <Tabs
        activeKey={activeKey ?? 'open'}
        onChange={onChangeTab}
        items={[
          {
            key: 'open',
            label: `Open / Held (${held.length})`,
            children: (
              <div style={{ paddingTop: 8 }}>
                {held.length === 0 ? (
                  <Empty
                    image={Empty.PRESENTED_IMAGE_SIMPLE}
                    description="No open or held orders"
                    style={{ marginTop: 48 }}
                  />
                ) : (
                  held.map((order) => renderOrderCard(order, false))
                )}
              </div>
            ),
          },
          {
            key: 'history',
            label: `History (${history.length})`,
            children: (
              <div style={{ paddingTop: 8 }}>
                {history.length === 0 ? (
                  <Empty
                    image={Empty.PRESENTED_IMAGE_SIMPLE}
                    description="No previous orders yet"
                    style={{ marginTop: 48 }}
                  />
                ) : (
                  <>
                    <Card
                      size="small"
                      style={{ marginBottom: 14, borderRadius: 12, border: '1px solid #eef0f4', background: '#fff' }}
                      bodyStyle={{ padding: '14px 16px' }}
                    >
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 12 }}>
                        <div>
                          <div style={{ fontSize: 12, color: '#8c8c8c' }}>Orders</div>
                          <div style={{ fontSize: 22, fontWeight: 700, color: '#111' }}>{history.filter((o) => o.status !== 'cancelled').length}</div>
                        </div>
                        <div>
                          <div style={{ fontSize: 12, color: '#8c8c8c' }}>Total sales</div>
                          <div style={{ fontSize: 22, fontWeight: 700, color: '#111' }}>{formatMoney(totalSales, currency)}</div>
                        </div>
                        <div>
                          <div style={{ fontSize: 12, color: '#8c8c8c' }}>Avg. ticket</div>
                          <div style={{ fontSize: 22, fontWeight: 700, color: '#111' }}>{formatMoney(avgTicket, currency)}</div>
                        </div>
                      </div>
                    </Card>
                    {history.map((order) => renderOrderCard(order, true))}
                  </>
                )}
              </div>
            ),
          },
        ]}
      />
    </Drawer>
  );
};

export default PreviousOrdersDrawer;
