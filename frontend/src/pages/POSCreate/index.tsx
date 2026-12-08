import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button, Card, Form, Input, Select, Space, Alert, notification, Typography, Divider } from 'antd';
import { PlusOutlined, CoffeeOutlined, PieChartOutlined, LeftOutlined } from '@ant-design/icons';
import { request } from '@/request';
import useLanguage from '@/locale/useLanguage';

const { Title, Text } = Typography;
const { Option } = Select;

const POSCreate = () => {
  const translate = useLanguage();
  const navigate = useNavigate();

  const [loading, setLoading] = useState(false);
  const [form] = Form.useForm();

  const [initializeType, setInitializeType] = useState<'coffee_shop' | 'pizza'>('coffee_shop');

  const handleCreate = async () => {
    try {
      setLoading(true);
      const values = await form.validateFields();

      const response = await request.post({
        entity: '/pos/create',
        jsonData: {
          name: values.name,
          type: values.type,
          config: {
            currency: values.currency || 'USD',
            taxRate: values.taxRate || 0,
            receiptFooter: values.receiptFooter || '',
            enableTips: true,
            tipPercentages: [10, 15, 20],
            requireCustomer: false,
            printReceipt: true,
          },
        },
      });

      if (response.success) {
        const result = response.result as { _id: string };
        const posId = result._id;
        notification.success({ message: translate('pos_created') || 'POS created successfully' });

        // Initialize with sample data
        const initResponse = await request.post({
          entity: `/pos/${posId}/initialize-sample`,
          jsonData: { type: values.type },
        });

        if (initResponse.success) {
          notification.success({ message: translate('sample_data_initialized') || 'Sample data initialized' });
        }

        navigate(`/pos/${posId}`);
      } else {
        notification.error({ message: response.message || 'Failed to create POS' });
      }
    } catch (error: any) {
      notification.error({ message: error.message || 'Failed to create POS' });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ padding: 24, maxWidth: 600, margin: '0 auto' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 24 }}>
        <Button type="text" icon={<LeftOutlined />} onClick={() => navigate('/pos')} />
        <Title level={3} style={{ margin: 0 }}>
          {translate('add_new') || 'Add New'} {translate('pos')}
        </Title>
      </div>

      <Card style={{ borderRadius: 12 }}>
        <Form
          form={form}
          layout="vertical"
          onFinish={handleCreate}
          style={{ padding: 24 }}
        >
          <Form.Item
            name="name"
            label={translate('pos_name') || 'POS Name'}
            rules={[{ required: true, message: 'Please enter POS name' }]}
          >
            <Input placeholder="e.g. Coffee Corner POS" />
          </Form.Item>

          <Form.Item
            name="type"
            label={translate('type')}
            rules={[{ required: true, message: 'Please select POS type' }]}
          >
            <Select>
              <Option value="coffee_shop">
                <CoffeeOutlined /> ☕ {translate('coffee_shop')}
              </Option>
              <Option value="pizza">
                <PieChartOutlined /> 🍕 {translate('pizza_restaurant')}
              </Option>
              <Option value="restaurant">🍝 {translate('restaurant')}</Option>
              <Option value="retail">🛍️ {translate('retail')}</Option>
              <Option value="custom">⚙️ {translate('custom')}</Option>
            </Select>
          </Form.Item>

          <Form.Item name="currency" label={translate('default_currency') || 'Currency'}>
            <Input placeholder="USD" />
          </Form.Item>

          <Form.Item
            name="taxRate"
            label={translate('tax_rate') || 'Tax Rate (%)'}
            rules={[{ type: 'number', min: 0 }]}
          >
            <Input type="number" placeholder="8.5" />
          </Form.Item>

          <Form.Item name="receiptFooter" label={translate('receipt_footer') || 'Receipt Footer'}>
            <Input.TextArea rows={2} placeholder="Thank you for visiting!" />
          </Form.Item>

          <Divider />

          <h4 style={{ margin: '16px 0 8px', fontSize: 14, fontWeight: 600, color: '#666' }}>
            {translate('initialize_sample_data') || 'Initialize with Sample Data'}
          </h4>
          <Text type="secondary">
            {translate('initialize_sample_desc') || 'Add sample products and inventory for your POS type'}
          </Text>

          <Space direction="vertical" style={{ width: '100%', marginBottom: 24 }}>
            <Button
              type={initializeType === 'coffee_shop' ? 'primary' : 'default'}
              block
              icon={<CoffeeOutlined />}
              onClick={() => setInitializeType('coffee_shop')}
            >
              ☕ {translate('coffee_shop')}
            </Button>
            <Button
              type={initializeType === 'pizza' ? 'primary' : 'default'}
              block
              icon={<PieChartOutlined />}
              onClick={() => setInitializeType('pizza')}
            >
              🍕 {translate('pizza_restaurant')}
            </Button>
          </Space>

          <div style={{ display: 'flex', gap: 12, justifyContent: 'flex-end' }}>
            <Button type="text" onClick={() => navigate('/pos')}>
              {translate('cancel')}
            </Button>
            <Button type="primary" htmlType="submit" loading={loading} block={false}>
              {translate('create')} {translate('pos')}
            </Button>
          </div>
        </Form>
      </Card>
    </div>
  );
};

export default POSCreate;