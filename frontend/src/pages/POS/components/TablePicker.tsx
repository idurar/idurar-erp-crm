import React from 'react';
import { Badge, Card, Empty, Modal, Space, Tag, Typography } from 'antd';
import type { PosTable } from '../types';

const { Text } = Typography;

interface TablePickerProps {
  open: boolean;
  tables: PosTable[];
  onSelect: (table: PosTable) => void;
  onClose: () => void;
}

const STATUS_COLOR: Record<string, string> = {
  available: '#52c41a',
  occupied: '#fa8c16',
  reserved: '#1677ff',
  cleaning: '#8c8c8c',
};

const TablePicker: React.FC<TablePickerProps> = ({ open, tables, onSelect, onClose }) => {
  const sections = Array.from(new Set(tables.map((table) => table.section || 'Main Floor')));

  return (
    <Modal open={open} onCancel={onClose} footer={null} title="Select a table" width={640} centered>
      {tables.length === 0 ? (
        <Empty description="No tables configured" />
      ) : (
        sections.map((section) => (
          <div key={section} style={{ marginBottom: 16 }}>
            <Text strong>{section}</Text>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(120px, 1fr))', gap: 10, marginTop: 8 }}>
              {tables
                .filter((table) => (table.section || 'Main Floor') === section)
                .map((table) => (
                  <Card
                    key={table._id}
                    hoverable
                    onClick={() => onSelect(table)}
                    styles={{ body: { padding: 10, textAlign: 'center' } }}
                    style={{ borderColor: STATUS_COLOR[table.status] || undefined }}
                  >
                    <div style={{ fontSize: 22 }}>{table.shape === 'round' ? '⭕' : '🪑'}</div>
                    <Text strong style={{ display: 'block' }}>
                      {table.name}
                    </Text>
                    <Space size={4} style={{ marginTop: 4 }}>
                      <Badge color={STATUS_COLOR[table.status]} />
                      <span style={{ fontSize: 11, textTransform: 'capitalize' }}>{table.status}</span>
                    </Space>
                    <div>
                      <Tag style={{ marginTop: 4 }}>{table.seats || 2} seats</Tag>
                    </div>
                  </Card>
                ))}
            </div>
          </div>
        ))
      )}
    </Modal>
  );
};

export default TablePicker;
