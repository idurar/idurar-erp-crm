import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  Badge,
  Button,
  Card,
  Empty,
  Form,
  Input,
  InputNumber,
  Modal,
  Popconfirm,
  Select,
  Space,
  Spin,
  Statistic,
  Tag,
  Tooltip,
  Typography,
  notification,
} from 'antd';
import {
  ArrowLeftOutlined,
  DeleteOutlined,
  EditOutlined,
  PlusOutlined,
  ReloadOutlined,
  ShoppingCartOutlined,
} from '@ant-design/icons';
import type { PosTable } from '@/pages/POS/types';
import { posApi } from '@/pages/POS/posApi';

const { Text, Title } = Typography;

const STATUS_META: Record<string, { color: string; label: string }> = {
  available: { color: '#52c41a', label: 'Available' },
  occupied: { color: '#fa8c16', label: 'Occupied' },
  reserved: { color: '#1677ff', label: 'Reserved' },
  cleaning: { color: '#8c8c8c', label: 'Cleaning' },
};

interface TableFormValues {
  name: string;
  number?: string;
  seats?: number;
  section?: string;
  shape?: 'square' | 'round' | 'rectangle';
}

const POSTables: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [tables, setTables] = useState<PosTable[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<PosTable | null>(null);
  const [saving, setSaving] = useState(false);
  const [form] = Form.useForm<TableFormValues>();

  const fetchTables = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    try {
      const data = await posApi.listTables(id);
      setTables(data);
    } catch (error) {
      notification.error({ message: 'Failed to load tables', description: (error as Error).message });
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    fetchTables();
  }, [fetchTables]);

  const openCreate = () => {
    setEditing(null);
    form.resetFields();
    form.setFieldsValue({ seats: 2, section: 'Main Floor', shape: 'square' });
    setModalOpen(true);
  };

  const openEdit = (table: PosTable) => {
    setEditing(table);
    form.setFieldsValue({
      name: table.name,
      number: table.number,
      seats: table.seats,
      section: table.section,
      shape: table.shape || 'square',
    });
    setModalOpen(true);
  };

  const handleSave = async () => {
    if (!id) return;
    try {
      const values = await form.validateFields();
      setSaving(true);
      if (editing) {
        const updated = await posApi.updateTable(id, editing._id, values);
        setTables((prev) => prev.map((entry) => (entry._id === updated._id ? updated : entry)));
        notification.success({ message: 'Table updated' });
      } else {
        const created = await posApi.createTable(id, values);
        setTables((prev) => [...prev, created].sort((a, b) => (a.number || '').localeCompare(b.number || '')));
        notification.success({ message: 'Table created' });
      }
      setModalOpen(false);
    } catch (error) {
      if (error && typeof error === 'object' && 'errorFields' in error) return;
      notification.error({ message: 'Failed to save table', description: (error as Error).message });
    } finally {
      setSaving(false);
    }
  };

  const changeStatus = async (table: PosTable, status: PosTable['status']) => {
    if (!id) return;
    try {
      const updated = await posApi.updateTable(id, table._id, { status });
      setTables((prev) => prev.map((entry) => (entry._id === updated._id ? updated : entry)));
    } catch (error) {
      notification.error({ message: 'Failed to update status', description: (error as Error).message });
    }
  };

  const removeTable = async (table: PosTable) => {
    if (!id) return;
    try {
      await posApi.deleteTable(id, table._id);
      setTables((prev) => prev.filter((entry) => entry._id !== table._id));
      notification.success({ message: `Removed ${table.name}` });
    } catch (error) {
      notification.error({ message: 'Failed to remove table', description: (error as Error).message });
    }
  };

  const startOrder = (table: PosTable) => {
    navigate(`/pos/${id}?table=${table._id}`);
  };

  const sections = Array.from(new Set(tables.map((table) => table.section || 'Main Floor')));
  const available = tables.filter((table) => table.status === 'available').length;
  const occupied = tables.filter((table) => table.status === 'occupied').length;
  const seats = tables.reduce((sum, table) => sum + (table.seats || 0), 0);

  return (
    <div style={{ padding: 24, minHeight: '100%', background: '#f5f7fb' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16, flexWrap: 'wrap', gap: 12 }}>
        <Space>
          <Button icon={<ArrowLeftOutlined />} onClick={() => navigate(`/pos/${id}`)}>
            Register
          </Button>
          <Title level={3} style={{ margin: 0 }}>
            Floor Plan
          </Title>
        </Space>
        <Space>
          <Button icon={<ReloadOutlined />} onClick={fetchTables}>
            Refresh
          </Button>
          <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>
            Add table
          </Button>
        </Space>
      </div>

      <Card style={{ borderRadius: 12, marginBottom: 16 }}>
        <Space size={48} wrap>
          <Statistic title="Tables" value={tables.length} />
          <Statistic title="Available" value={available} valueStyle={{ color: '#52c41a' }} />
          <Statistic title="Occupied" value={occupied} valueStyle={{ color: '#fa8c16' }} />
          <Statistic title="Total seats" value={seats} />
        </Space>
      </Card>

      {loading ? (
        <div style={{ display: 'flex', justifyContent: 'center', padding: 60 }}>
          <Spin size="large" />
        </div>
      ) : tables.length === 0 ? (
        <Card style={{ borderRadius: 12 }}>
          <Empty description="No tables yet. Add your first table to start table service.">
            <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>
              Add table
            </Button>
          </Empty>
        </Card>
      ) : (
        sections.map((section) => (
          <div key={section} style={{ marginBottom: 24 }}>
            <Text strong style={{ fontSize: 15 }}>
              {section}
            </Text>
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))',
                gap: 14,
                marginTop: 10,
              }}
            >
              {tables
                .filter((table) => (table.section || 'Main Floor') === section)
                .map((table) => {
                  const meta = STATUS_META[table.status] || STATUS_META.available;
                  return (
                    <Card
                      key={table._id}
                      style={{ borderRadius: 12, borderTop: `4px solid ${meta.color}` }}
                      styles={{ body: { padding: 14 } }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                        <div>
                          <Text strong style={{ fontSize: 16 }}>
                            {table.name}
                          </Text>
                          <div style={{ fontSize: 12, color: '#8c8c8c' }}>
                            {table.seats || 2} seats · {table.shape || 'square'}
                          </div>
                        </div>
                        <Badge color={meta.color} text={meta.label} />
                      </div>

                      <Space style={{ marginTop: 10 }} wrap size={4}>
                        <Tooltip title="Start / continue order">
                          <Button
                            size="small"
                            type="primary"
                            icon={<ShoppingCartOutlined />}
                            onClick={() => startOrder(table)}
                          >
                            Order
                          </Button>
                        </Tooltip>
                        <Select
                          size="small"
                          value={table.status}
                          style={{ width: 110 }}
                          onChange={(value) => changeStatus(table, value as PosTable['status'])}
                          options={Object.entries(STATUS_META).map(([value, entry]) => ({
                            value,
                            label: entry.label,
                          }))}
                        />
                      </Space>

                      <div style={{ marginTop: 8, display: 'flex', justifyContent: 'flex-end', gap: 4 }}>
                        <Button size="small" type="text" icon={<EditOutlined />} onClick={() => openEdit(table)} />
                        <Popconfirm title="Remove this table?" onConfirm={() => removeTable(table)} okText="Yes" cancelText="No">
                          <Button size="small" type="text" danger icon={<DeleteOutlined />} />
                        </Popconfirm>
                      </div>
                    </Card>
                  );
                })}
            </div>
          </div>
        ))
      )}

      <Modal
        open={modalOpen}
        title={editing ? `Edit ${editing.name}` : 'Add table'}
        onCancel={() => setModalOpen(false)}
        onOk={handleSave}
        confirmLoading={saving}
        okText={editing ? 'Save' : 'Create'}
      >
        <Form form={form} layout="vertical" style={{ marginTop: 12 }}>
          <Form.Item name="name" label="Name" rules={[{ required: true, message: 'Table name is required' }]}>
            <Input placeholder="e.g. Table 9" />
          </Form.Item>
          <Space style={{ width: '100%' }} size={12}>
            <Form.Item name="number" label="Number" style={{ flex: 1 }}>
              <Input placeholder="9" />
            </Form.Item>
            <Form.Item name="seats" label="Seats" style={{ flex: 1 }}>
              <InputNumber min={1} style={{ width: '100%' }} />
            </Form.Item>
          </Space>
          <Space style={{ width: '100%' }} size={12}>
            <Form.Item name="section" label="Section" style={{ flex: 1 }}>
              <Input placeholder="Main Floor" />
            </Form.Item>
            <Form.Item name="shape" label="Shape" style={{ flex: 1 }}>
              <Select
                options={[
                  { value: 'square', label: 'Square' },
                  { value: 'round', label: 'Round' },
                  { value: 'rectangle', label: 'Rectangle' },
                ]}
              />
            </Form.Item>
          </Space>
        </Form>
      </Modal>
    </div>
  );
};

export default POSTables;
