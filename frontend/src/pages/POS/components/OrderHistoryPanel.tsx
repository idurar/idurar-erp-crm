import React from 'react';
import { Badge, Button, List, Tag, Typography, Tooltip, notification } from 'antd';
import { ClockCircleOutlined, EditOutlined, PlayCircleOutlined } from '@ant-design/icons';
import type { PosOrder } from '../types';
import { formatMoney, orderTypeLabel } from '../utils';
import { posApi } from '../posApi';

const { Text } = Typography;

interface OrderHistoryPanelProps {
  orders: PosOrder[];
  heldOrders: PosOrder[];
  currency: string;
  onResume: (order: PosOrder) => void;
  onView: (order: PosOrder) => void;
  onCancel: (order: PosOrder) => void;
}

const statusTag = (status: string) => {
  switch (status) {
    case 'held':
    case 'open':
      return <Tag color="orange">Open</Tag>;
    case 'preparing':
      return <Tag color="blue">Preparing</Tag>;
    case 'ready':
      return <Tag color="green">Ready</Tag>;
    case 'served':
      return <Tag color="green">Served</Tag>;
    case 'completed':
      return <Tag color="green">Completed</Tag>;
    case 'cancelled':
      return <Tag color="red">Cancelled</Tag>;
    default:
      return <Tag>{status}</Tag>;
  }
};

const OrderHistoryPanel: React.FC<OrderHistoryPanelProps> = ({
  orders,
  heldOrders,
  currency,
  onResume,
  onView,
  onCancel,
}) => {
  const allOrders = [...heldOrders, ...orders];

  const handleCancel = async (order: PosOrder) => {
    try {
      await onCancel(order);
      notification.success({ message: 'Order cancelled' });
    } catch {
      notification.error({ message: 'Failed to cancel order' });
    }
  };

  if (allOrders.length === 0) {
    return (
      <div style={{ padding: 40, display: 'flex', flexDirection: 'column', alignItems: 'center', color: '#8c8c8c' }}>
        <ClockCircleOutlined style={{ fontSize: 40, marginBottom: 12 }} />
        <Text>No orders yet</Text>
      </div>
    );
  }

  return (
    <List
      dataSource={allOrders}
      itemLayout="horizontal"
      size="small"
      renderItem={(order) => (
        <List.Item key={order._id} style={{ padding: '8px 0' }} actions={[
          <Tooltip key="resume" title="Resume">
            <Button key="resume" type="text" size="small" icon={<PlayCircleOutlined />} onClick={() => onResume(order)} />
          </Tooltip>,
          <Tooltip key="view" title="View details">
            <Button key="view" type="text" size="small" icon={<EditOutlined />} onClick={() => onView(order)} />
          </Tooltip>,
          <Tooltip key="cancel" title="Cancel">
            <Button key="cancel" type="text" size="small" danger icon={<ClockCircleOutlined />} onClick={() => handleCancel(order)} />
          </Tooltip>,
        ]}>
          <div style={{ flex: 1, minWidth: 0 }}>
            <Text strong style={{ fontSize: 13 }} ellipsis title={order._id}>
              Order #{order.orderNumber || order._id?.slice(-6)}
            </Text>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 4, flexWrap: 'wrap' }}>
              {statusTag(order.status)}
              <Tag color={order.paymentStatus === 'paid' ? 'green' : order.paymentStatus === 'partially' ? 'orange' : 'red'}>
                {order.paymentStatus}
              </Tag>
              <span style={{ fontSize: 11, color: '#8c8c8c' }}>{orderTypeLabel(order.orderType)}</span>
              {order.table && (
                <span style={{ fontSize: 11, color: '#8c8c8c' }}>
                  {typeof order.table === 'string' ? order.table : order.table?.name}
                </span>
              )}
            </div>
            <div style={{ marginTop: 6, display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
              <span style={{ fontSize: 12, color: '#595959' }}>
                {order.customer?.name || 'Guest'}
              </span>
              <Text strong style={{ fontSize: 15, color: '#165DFF' }}>
                {formatMoney(order.total || 0, currency)}
              </Text>
            </div>
          </div>
        </List.Item>
      )}
    />
  );
};

export default OrderHistoryPanel;
