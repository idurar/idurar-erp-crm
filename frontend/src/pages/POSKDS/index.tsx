import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  Badge,
  Button,
  Card,
  Empty,
  Segmented,
  Space,
  Spin,
  Tag,
  Tooltip,
  Typography,
  notification,
} from 'antd';
import {
  ArrowLeftOutlined,
  CheckOutlined,
  ClockCircleOutlined,
  FireOutlined,
  ReloadOutlined,
  ThunderboltOutlined,
} from '@ant-design/icons';
import type { PosOrder, PosOrderItem } from '@/pages/POS/types';
import { posApi } from '@/pages/POS/posApi';
import { orderTypeLabel } from '@/pages/POS/utils';

const { Text, Title } = Typography;

type Station = 'all' | 'kitchen' | 'barista' | 'counter';

const STATION_LABEL: Record<string, string> = {
  all: 'All stations',
  kitchen: 'Production',
  barista: '☕ Barista',
  counter: '🧾 Counter',
};

const PREP_NEXT: Record<string, { next: string; label: string; type: 'primary' | 'default' }> = {
  queued: { next: 'preparing', label: 'Start', type: 'primary' },
  preparing: { next: 'ready', label: 'Mark ready', type: 'primary' },
  ready: { next: 'served', label: 'Served', type: 'default' },
};

function minutesSince(date?: string): number {
  if (!date) return 0;
  return Math.max(0, Math.floor((Date.now() - new Date(date).getTime()) / 60000));
}

function urgency(minutes: number): { color: string; bg: string; label: string } {
  if (minutes >= 15) return { color: '#cf1322', bg: '#fff1f0', label: 'Late' };
  if (minutes >= 8) return { color: '#d46b08', bg: '#fff7e6', label: 'Due' };
  return { color: '#389e0d', bg: '#f6ffed', label: 'New' };
}

const KdsTicket: React.FC<{
  order: PosOrder;
  onAdvanceItem: (order: PosOrder, item: PosOrderItem) => void;
  onBumpOrder: (order: PosOrder) => void;
  busyItemId?: string;
}> = ({ order, onAdvanceItem, onBumpOrder, busyItemId }) => {
  const minutes = minutesSince(order.created);
  const tone = urgency(minutes);
  const items = order.items || [];

  return (
    <Card
      styles={{ body: { padding: 12 } }}
      style={{ borderRadius: 12, borderTop: `4px solid ${tone.color}`, background: tone.bg }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <div>
          <Text strong style={{ fontSize: 16 }}>
            #{order.orderNumber || '—'}
          </Text>
          <div style={{ fontSize: 12, color: '#595959' }}>
            {orderTypeLabel(order.orderType)}
            {typeof order.table === 'object' && order.table?.name ? ` · ${order.table.name}` : ''}
          </div>
        </div>
        <Tag color={tone.color} icon={<ClockCircleOutlined />}>
          {minutes}m
        </Tag>
      </div>

      {order.customer?.name ? (
        <div style={{ marginTop: 4, fontSize: 12 }}>👤 {order.customer.name}</div>
      ) : null}
      {order.notes ? (
        <div style={{ marginTop: 4, fontSize: 12, color: '#d46b08' }}>📝 {order.notes}</div>
      ) : null}

      <div style={{ marginTop: 8 }}>
        {items.map((item, index) => {
          const itemId = item._id || String(index);
          const prep = item.prepStatus || 'queued';
          const action = PREP_NEXT[prep];
          const modifierText = (item.modifiers || [])
            .map((m) => `${m.group}: ${m.option}`)
            .join(', ');
          return (
            <div
              key={itemId}
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                padding: '6px 0',
                borderBottom: '1px dashed #e8e8e8',
                opacity: prep === 'served' ? 0.45 : 1,
              }}
            >
              <div style={{ minWidth: 0, flex: 1 }}>
                <Text strong>
                  {item.quantity}× {item.itemName}
                </Text>
                {modifierText ? <div style={{ fontSize: 11, color: '#8c8c8c' }}>{modifierText}</div> : null}
                {item.note ? <div style={{ fontSize: 11, color: '#fa8c16' }}>📝 {item.note}</div> : null}
              </div>
              {action ? (
                <Button
                  size="small"
                  type={action.type}
                  loading={busyItemId === itemId}
                  onClick={() => onAdvanceItem(order, item)}
                >
                  {prep === 'queued' ? <FireOutlined /> : null} {action.label}
                </Button>
              ) : (
                <Tag color="green">
                  <CheckOutlined /> Done
                </Tag>
              )}
            </div>
          );
        })}
      </div>

      <Button
        block
        style={{ marginTop: 10 }}
        icon={<ThunderboltOutlined />}
        onClick={() => onBumpOrder(order)}
      >
        Bump whole ticket
      </Button>
    </Card>
  );
};

const POSKDS: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [station, setStation] = useState<Station>('all');
  const [orders, setOrders] = useState<PosOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyKey, setBusyKey] = useState<string>('');
  const [lastSync, setLastSync] = useState<Date>(new Date());

  const fetchOrders = useCallback(async () => {
    if (!id) return;
    try {
      const data = await posApi.getKds(id, station);
      setOrders(data);
      setLastSync(new Date());
    } catch (error) {
      notification.error({ message: 'Failed to load kitchen orders', description: (error as Error).message });
    } finally {
      setLoading(false);
    }
  }, [id, station]);

  useEffect(() => {
    setLoading(true);
    fetchOrders();
  }, [fetchOrders]);

  // Auto-refresh every 15s.
  useEffect(() => {
    const timer = window.setInterval(fetchOrders, 15000);
    return () => window.clearInterval(timer);
  }, [fetchOrders]);

  const columns = useMemo(() => {
    const queued = orders.filter((order) => (order.kitchenStatus || 'pending') === 'pending');
    const inProgress = orders.filter((order) => order.kitchenStatus === 'in_progress');
    const ready = orders.filter((order) => order.kitchenStatus === 'ready');
    return [
      { key: 'pending', title: 'Queued', color: '#d4b106', orders: queued },
      { key: 'in_progress', title: 'In progress', color: '#d46b08', orders: inProgress },
      { key: 'ready', title: 'Ready to serve', color: '#389e0d', orders: ready },
    ];
  }, [orders]);

  const advanceItem = async (order: PosOrder, item: PosOrderItem) => {
    if (!id || !item._id) return;
    const prep = item.prepStatus || 'queued';
    const next = PREP_NEXT[prep]?.next;
    if (!next) return;
    setBusyKey(item._id);
    try {
      const updated = await posApi.updateOrderItemStatus(id, order._id, item._id, next);
      setOrders((prev) => prev.map((entry) => (entry._id === updated._id ? updated : entry)));
    } catch (error) {
      notification.error({ message: 'Failed to update item', description: (error as Error).message });
    } finally {
      setBusyKey('');
    }
  };

  const bumpOrder = async (order: PosOrder) => {
    if (!id) return;
    const status = order.kitchenStatus === 'ready' ? 'served' : 'ready';
    setBusyKey(order._id);
    try {
      const updated = await posApi.updateOrderStatus(id, order._id, { status, kitchenStatus: status });
      setOrders((prev) => prev.map((entry) => (entry._id === updated._id ? updated : entry)));
    } catch (error) {
      notification.error({ message: 'Failed to update ticket', description: (error as Error).message });
    } finally {
      setBusyKey('');
    }
  };

  const totalItems = orders.reduce((sum, order) => sum + (order.items || []).length, 0);

  return (
    <div style={{ height: '100%', display: 'flex', flexDirection: 'column', background: '#0b1b3a' }}>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
          padding: '10px 16px',
          background: '#0b1b3a',
          color: '#fff',
          flexWrap: 'wrap',
          borderBottom: '1px solid #1d2f57',
        }}
      >
        <Space size={10} wrap>
          <Tooltip title="Back to register">
            <Button type="text" style={{ color: '#fff' }} icon={<ArrowLeftOutlined />} onClick={() => navigate(`/pos/${id}`)} />
          </Tooltip>
          <Title level={4} style={{ color: '#fff', margin: 0 }}>
            Production Display
          </Title>
          <Badge count={orders.length} showZero color="#165DFF" />
          <Tag color="blue">{totalItems} items</Tag>
        </Space>
        <Space wrap>
          <Segmented
            value={station}
            onChange={(value) => setStation(value as Station)}
            options={[
              { label: STATION_LABEL.all, value: 'all' },
              { label: STATION_LABEL.kitchen, value: 'kitchen' },
              { label: STATION_LABEL.barista, value: 'barista' },
              { label: STATION_LABEL.counter, value: 'counter' },
            ]}
          />
          <Text style={{ color: '#8aa0c7', fontSize: 12 }}>
            Synced {lastSync.toLocaleTimeString()}
          </Text>
          <Button icon={<ReloadOutlined />} onClick={fetchOrders}>
            Refresh
          </Button>
        </Space>
      </div>

      {loading ? (
        <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <Spin size="large" tip="Loading tickets…" />
        </div>
      ) : orders.length === 0 ? (
        <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <Empty description="No active tickets. New orders will appear here automatically." />
        </div>
      ) : (
        <div style={{ flex: 1, overflow: 'auto', padding: 16 }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(280px, 1fr))', gap: 16 }}>
            {columns.map((column) => (
              <div key={column.key}>
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    marginBottom: 10,
                    color: '#fff',
                  }}
                >
                  <Text strong style={{ color: '#fff', fontSize: 15 }}>
                    {column.title}
                  </Text>
                  <Badge count={column.orders.length} color={column.color} />
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                  {column.orders.length === 0 ? (
                    <div
                      style={{
                        border: '1px dashed #2b3f6b',
                        borderRadius: 12,
                        padding: 20,
                        textAlign: 'center',
                        color: '#5b6f96',
                        fontSize: 12,
                      }}
                    >
                      Empty
                    </div>
                  ) : (
                    column.orders.map((order) => (
                      <KdsTicket
                        key={order._id}
                        order={order}
                        onAdvanceItem={advanceItem}
                        onBumpOrder={bumpOrder}
                        busyItemId={busyKey}
                      />
                    ))
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {orders.length > 0 && (
        <div style={{ padding: '6px 16px', background: '#0b1b3a', color: '#5b6f96', fontSize: 12, borderTop: '1px solid #1d2f57' }}>
          Tickets: {orders.length} · Ready: {orders.filter((o) => o.kitchenStatus === 'ready').length} · Oldest:{' '}
          {Math.max(...orders.map((o) => minutesSince(o.created)))}m
        </div>
      )}
    </div>
  );
};

export default POSKDS;
