import React, { useEffect, useState } from 'react';
import { Button, Card, List, Space, Tag, Empty, notification } from 'antd';
import { PlusOutlined, CoffeeOutlined, PieChartOutlined, EditOutlined, DeleteOutlined } from '@ant-design/icons';
import { useNavigate } from 'react-router-dom';
import { request } from '@/request';
import useLanguage from '@/locale/useLanguage';

const POSList = () => {
  const translate = useLanguage();
  const navigate = useNavigate();
  const [posList, setPosList] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchPOSList();
  }, []);

  const fetchPOSList = async () => {
    try {
      setLoading(true);
      const response = await request.get({ entity: '/pos/list' });
      if (response.success) {
        setPosList(response.result as any[]);
      }
    } catch (error) {
      console.error('Failed to fetch POS list:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (id: string, name: string) => {
    if (!window.confirm(`Delete POS "${name}"?`)) return;
    try {
      const response = await request.delete({ entity: 'pos', id });
      if (response.success) {
        notification.success({ message: translate('delete') || 'Deleted' });
        fetchPOSList();
      }
    } catch (error) {
      notification.error({ message: translate('failed_to_delete') || 'Failed to delete' });
    }
  };

  const handleCreate = () => {
    navigate('/pos/create');
  };

  if (loading) {
    return (
      <div style={{ padding: 24, textAlign: 'center' }}>
        <div style={{ fontSize: 48, marginBottom: 16 }}>⏳</div>
        <p>{translate('loading')}</p>
      </div>
    );
  }

  return (
    <div style={{ padding: 24, maxWidth: 1000, margin: '0 auto' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 }}>
        <h1 style={{ margin: 0, fontSize: 24, fontWeight: 600 }}>{translate('pos')}</h1>
        <Button type="primary" icon={<PlusOutlined />} onClick={handleCreate}>
          {translate('add_new') || 'Add New'}
        </Button>
      </div>

      {posList.length === 0 ? (
        <Card
          style={{ textAlign: 'center', padding: 60 }}
          actions={[
            <Button key="init-coffee" type="primary" icon={<CoffeeOutlined />} onClick={() => navigate('/pos/create')}>
              ☕ {translate('coffee_shop')}
            </Button>,
            <Button key="init-pizza" type="primary" icon={<PieChartOutlined />} onClick={() => navigate('/pos/create')}>
              🍕 {translate('pizza_restaurant')}
            </Button>,
          ]}
        >
          <Empty
            image={Empty.PRESENTED_IMAGE_SIMPLE}
            description={translate('no_pos_found') || 'No POS systems found. Create one to get started.'}
            style={{ marginBottom: 24 }}
          />
          <p>{translate('initialize_sample_data') || 'Initialize with sample data for Coffee Shop or Pizza Restaurant.'}</p>
        </Card>
      ) : (
        <List
          itemLayout="horizontal"
          dataSource={posList}
          renderItem={item => (
            <List.Item
              key={item._id}
              style={{ borderBottom: '1px solid #f0f0f0' }}
              actions={[
                <a key="view" onClick={() => navigate(`/pos/${item._id}`)}>
                  {translate('open') || 'Open'}
                </a>,
                <a key="edit" onClick={() => navigate(`/pos/${item._id}`)}>
                  <EditOutlined />
                </a>,
                <a
                  key="delete"
                  onClick={() => handleDelete(item._id, item.name)}
                  style={{ color: '#ff4d4f' }}
                >
                  <DeleteOutlined />
                </a>,
              ]}
            >
              <List.Item.Meta
                avatar={
                  <div style={{ fontSize: 32, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    {item.type === 'pizza' ? '🍕' : '☕'}
                  </div>
                }
                title={<div style={{ fontWeight: 600 }}>{item.name}</div>}
                description={
                  <div style={{ fontSize: 12, color: '#666' }}>
                    {item.type === 'pizza' ? translate('pizza_restaurant') : translate('coffee_shop')}
                  </div>
                }
              />
              <Space>
                <Tag color={item.type === 'pizza' ? 'red' : 'orange'}>
                  {item.type === 'pizza' ? translate('pizza_restaurant') : translate('coffee_shop')}
                </Tag>
                <Tag color={item.enabled ? 'green' : 'default'}>
                  {item.enabled ? translate('enabled') : translate('disabled')}
                </Tag>
              </Space>
            </List.Item>
          )}
        />
      )}
    </div>
  );
};

export default POSList;