import React from 'react';
import { Button, Divider, Modal, Space, Tag, Table, Tooltip, Typography } from 'antd';
import type { ColumnType } from 'antd/es/table';
import { DeleteOutlined, ReloadOutlined } from '@ant-design/icons';
import type { PosOrder } from '../types';
import { formatMoney, orderTypeLabel } from '../utils';

const { Text, Title } = Typography;

interface OrderDetailModalProps {
  open: boolean;
  order: PosOrder | null;
  currency: string;
  onClose: () => void;
  onEdit: (order: PosOrder) => void;
  onCancel: (order: PosOrder) => void;
}

const columns: ColumnType<any>[] = [
  {
    title: 'Item',
    dataIndex: 'itemName',
    key: 'itemName',
    render: (text: string, record: any) => (
      <Space>
        <Text strong>{text}</Text>
        {record.note ? <Tag style={{ fontSize: 10 }}>{record.note}</Tag> : null}
      </Space>
    ),
  },
  {
    title: 'Qty',
    dataIndex: 'quantity',
    key: 'quantity',
    align: 'center',
  },
  {
    title: 'Price',
    dataIndex: 'price',
    key: 'price',
    align: 'right',
    render: (price: number) => formatMoney(Number(price) || 0),
  },
  {
    title: 'Total',
    dataIndex: 'total',
    key: 'total',
    align: 'right',
    render: (total: number) => formatMoney(Number(total) || 0),
  },
  {
    title: 'Status',
    dataIndex: 'prepStatus',
    key: 'prepStatus',
    align: 'center',
    render: (status: string) => <Tag color="blue">{status || 'pending'}</Tag>,
  },
];

const OrderDetailModal: React.FC<OrderDetailModalProps> = ({
  open,
  order,
  currency,
  onClose,
  onEdit,
  onCancel,
}) => {
  const canEdit = Boolean(order) && order?.status !== 'cancelled';
  const items = (order?.items || []).map((item, index) => ({
    key: item._id || `item-${index}`,
    itemName: item.itemName,
    quantity: item.quantity,
    price: Number(item.basePrice ?? item.price),
    total: Number(item.total),
    note: item.note,
    prepStatus: item.prepStatus || 'pending',
  }));

  const subTotal = Number(order?.subTotal) || 0;
  const taxTotal = Number(order?.taxTotal) || 0;
  const discount = Number(order?.discount) || 0;
  const tip = Number(order?.tip) || 0;
  const grandTotal = Number(order?.total) || 0;

  return (
    <Modal
      open={open}
      title={null}
      onCancel={onClose}
      footer={null}
      width={640}
      destroyOnClose
    >
      <div style={{ padding: 24 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
          <Title level={4} style={{ margin: 0 }}>
            Order #{order?.orderNumber || '—'}
          </Title>
          <Space size={8}>
            <Tag color={order?.status === 'completed' ? 'green' : 'blue'}>
              {order?.status || '—'}
            </Tag>
            <Tag>{orderTypeLabel(order?.orderType || '')}</Tag>
          </Space>
        </div>

        <div style={{ marginBottom: 20, fontSize: 13, color: '#595959' }}>
          <Text strong>Customer:</Text>{' '}
          {order?.customer?.name || 'Walk-in'}
          {order?.customer?.phone ? ` · ${order.customer.phone}` : null}
          <br />
          <Text strong>Table:</Text>{' '}
          {typeof order?.table === 'object' && order.table?.name
            ? order.table.name
            : typeof order?.table === 'string'
              ? order.table
              : '—'}
          <br />
          <Text strong>Date:</Text>{' '}
          {order?.created ? new Date(order.created).toLocaleString() : '—'}
          <br />
          <Text strong>Payment status:</Text>{' '}
          {order?.paymentStatus || '—'}
        </div>

        <Divider style={{ marginBottom: 12 }} />
        <Title level={5} style={{ margin: '0 0 12px 0', color: '#595959' }}>
          Items ({items.length})
        </Title>
        <Table
          dataSource={items}
          columns={columns}
          rowKey="key"
          size="middle"
          scroll={{ x: 700 }}
          locale={{ emptyText: 'No items' }}
        />

        <Divider style={{ margin: '20px 0 12px 0' }} />
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, fontSize: 13 }}>
          <Text>Subtotal:</Text>
          <Text strong style={{ marginLeft: 8 }}>{formatMoney(subTotal, currency)}</Text>
        </div>
        {taxTotal > 0 && (
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, fontSize: 13 }}>
            <Text>Tax:</Text>
            <Text strong style={{ marginLeft: 8 }}>{formatMoney(taxTotal, currency)}</Text>
          </div>
        )}
        {discount > 0 && (
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, fontSize: 13 }}>
            <Text>Discount:</Text>
            <Text strong style={{ marginLeft: 8, color: '#cf1322' }}>- {formatMoney(discount, currency)}</Text>
          </div>
        )}
        {tip > 0 && (
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, fontSize: 13 }}>
            <Text>Tip:</Text>
            <Text strong style={{ marginLeft: 8 }}>{formatMoney(tip, currency)}</Text>
          </div>
        )}
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 8, paddingTop: 12, borderTop: '1px dashed #d9d9d9' }}>
          <Text strong style={{ fontSize: 16 }}>Total:</Text>
          <Text strong style={{ marginLeft: 8, fontSize: 18, color: '#165DFF' }}>
            {formatMoney(grandTotal, currency)}
          </Text>
        </div>
      </div>

      <div style={{ padding: '16px 24px', display: 'flex', justifyContent: 'flex-end', gap: 10, background: '#fafafa', borderTop: '1px solid #f0f0f0' }}>
        <Button onClick={onClose}>Close</Button>
        <Button
          icon={<ReloadOutlined />}
          onClick={() => canEdit && onEdit(order!)}
          disabled={!canEdit}
          style={{ background: '#1d2f57', color: '#fff', borderColor: '#2b3f6b' }}
        >
          Edit order
        </Button>
        <Tooltip title="Cancel order">
          <Button
            danger
            icon={<DeleteOutlined />}
            onClick={() => canEdit && onCancel(order!)}
            disabled={!canEdit}
          />
        </Tooltip>
      </div>
    </Modal>
  );
};

export default OrderDetailModal;
