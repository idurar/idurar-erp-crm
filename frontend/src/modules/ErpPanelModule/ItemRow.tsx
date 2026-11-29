import { useState, useEffect } from 'react';
import { Form, Input, InputNumber, Row, Col } from 'antd';

import { DeleteOutlined } from '@ant-design/icons';
import { useMoney } from '@/settings';
import calculate from '@/utils/calculate';
import useLanguage from '@/locale/useLanguage';

import { request } from '@/request';

import AutoCompleteAsync from '@/components/AutoCompleteAsync';

export default function ItemRow({ field, remove, current = null, form }) {
  const translate = useLanguage();
  const [totalState, setTotal] = useState(undefined);
  const [price, setPrice] = useState(0);
  const [quantity, setQuantity] = useState(0);

  // Auto-filled values when a product is selected
  const [autoFill, setAutoFill] = useState({ itemName: '', description: '', price: '' });
  const [productInfo, setProductInfo] = useState(null);

  // Local controlled state for auto-fillable fields (synced to form)
  const [localItemName, setLocalItemName] = useState('');
  const [localDescription, setLocalDescription] = useState('');
  const [localPrice, setLocalPrice] = useState('');

  const money = useMoney();
  const updateQt = (value) => {
    setQuantity(value);
  };
  const updatePrice = (value) => {
    setPrice(value);
  };

  // Initialize from current (read/update mode)
  useEffect(() => {
    if (current) {
      const { items, invoice } = current;

      if (invoice) {
        const item = invoice[field.fieldKey];
        if (item) {
          setQuantity(item.quantity);
          setPrice(item.price);
          setAutoFill({
            itemName: item.itemName || '',
            description: item.description || '',
            price: item.price || '',
          });
          setLocalItemName(item.itemName || '');
          setLocalDescription(item.description || '');
          setLocalPrice(item.price || '');
        }
      } else {
        const item = items[field.fieldKey];
        if (item) {
          setQuantity(item.quantity);
          setPrice(item.price);
          setAutoFill({
            itemName: item.itemName || '',
            description: item.description || '',
            price: item.price || '',
          });
          setLocalItemName(item.itemName || '');
          setLocalDescription(item.description || '');
          setLocalPrice(item.price || '');
        }
      }
    }
  }, [current]);

  // Sync autoFill (from product selection) into local state
  useEffect(() => {
    setLocalItemName(autoFill.itemName || '');
    setLocalDescription(autoFill.description || '');
    setLocalPrice(autoFill.price || '');
  }, [autoFill]);

  // Form.List exposes `field.name` as the row index; form APIs need the full path.
  const namePath = (key) => ['items', field.name, key];

  // Sync local state to the form so submitted values include auto-filled data
  useEffect(() => {
    if (!form) return;
    form.setFieldValue(namePath('itemName'), localItemName || '');
    form.setFieldValue(namePath('description'), localDescription || '');
    form.setFieldValue(namePath('price'), localPrice === '' ? undefined : Number(localPrice));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [localItemName, localDescription, localPrice, form, field.name]);

  useEffect(() => {
    const currentTotal = calculate.multiply(price, quantity);
    setTotal(currentTotal);
  }, [price, quantity]);

  // Resolve selected product details and auto-fill itemName / price / description
  const handleProductChange = async (productId) => {
    if (!productId) {
      setAutoFill({ itemName: '', description: '', price: '' });
      setProductInfo(null);
      setLocalItemName('');
      setLocalDescription('');
      setLocalPrice('');
      setPrice(0);
      if (form) {
        form.setFieldValue(namePath('product'), undefined);
        form.setFieldValue(namePath('itemName'), '');
        form.setFieldValue(namePath('description'), '');
        form.setFieldValue(namePath('price'), undefined);
      }
      return;
    }
    try {
      const response = await request.read({ entity: 'product', id: productId });
      if (response && response.result) {
        const product = response.result;
        setAutoFill({
          itemName: product.name || '',
          description: product.description || '',
          price: String(product.price || 0),
        });
        setProductInfo(product);
        setLocalItemName(product.name || '');
        setLocalDescription(product.description || '');
        setLocalPrice(String(product.price || 0));
        setPrice(product.price || 0);
        if (form) {
          form.setFieldValue(namePath('product'), product._id);
          form.setFieldValue(namePath('itemName'), product.name || '');
          form.setFieldValue(namePath('description'), product.description || '');
          form.setFieldValue(namePath('price'), product.price || 0);
        }
      }
    } catch (error) {
      // ignore read errors; user can still type manually
    }
  };

  return (
    <Row gutter={[12, 12]} style={{ position: 'relative' }}>
      <Col className="gutter-row" span={4}>
        <Form.Item
          name={[field.name, 'product']}
          label={translate('Product')}
        >
          <AutoCompleteAsync
            entity={'product'}
            displayLabels={['name', 'sku']}
            searchFields={'name,sku'}
            outputValue={'_id'}
            placeholder={translate('Select product')}
            onChange={handleProductChange}
          />
          {productInfo && productInfo.trackStock !== false && (
            <div style={{ fontSize: 11, marginTop: 4 }}>
              {`Available: ${productInfo.availableQuantity ?? productInfo.stockQuantity}`}
              {productInfo.availableQuantity != null &&
                productInfo.availableQuantity <= (productInfo.minStock || 0) &&
                productInfo.availableQuantity > 0 && (
                  <span style={{ color: '#faad14', marginLeft: 6 }}>⚠ Low stock</span>
                )}
              {productInfo.availableQuantity != null &&
                productInfo.availableQuantity <= 0 && (
                  <span style={{ color: '#f5222d', marginLeft: 6 }}>⛔ Out of stock</span>
                )}
            </div>
          )}
        </Form.Item>
      </Col>
      <Col className="gutter-row" span={4}>
        <Form.Item
          name={[field.name, 'itemName']}
          rules={[
            {
              required: true,
              message: 'Missing itemName name',
            },
            {
              pattern: /^(?!\s*$)[\s\S]+$/,
              message: 'Item Name must contain alphanumeric or special characters',
            },
          ]}
        >
          <Input
            placeholder="Item Name"
            value={localItemName}
            onChange={(e) => setLocalItemName(e.target.value)}
          />
        </Form.Item>
      </Col>
      <Col className="gutter-row" span={4}>
        <Form.Item name={[field.name, 'description']}>
          <Input
            placeholder="description Name"
            value={localDescription}
            onChange={(e) => setLocalDescription(e.target.value)}
          />
        </Form.Item>
      </Col>
      <Col className="gutter-row" span={3}>
        <Form.Item name={[field.name, 'quantity']} rules={[{ required: true }]}>
          <InputNumber style={{ width: '100%' }} min={0} onChange={updateQt} />
        </Form.Item>
      </Col>
      <Col className="gutter-row" span={4}>
        <Form.Item name={[field.name, 'price']} rules={[{ required: true }]}>
          <InputNumber
            className="moneyInput"
            onChange={(val) => {
              setPrice(val);
              setLocalPrice(val == null ? '' : String(val));
            }}
            min={0}
            controls={false}
            value={localPrice === '' ? undefined : Number(localPrice)}
            addonAfter={money.currency_position === 'after' ? money.currency_symbol : undefined}
            addonBefore={money.currency_position === 'before' ? money.currency_symbol : undefined}
          />
        </Form.Item>
      </Col>
      <Col className="gutter-row" span={5}>
        <Form.Item name={[field.name, 'total']}>
          <Form.Item>
            <InputNumber
              readOnly
              className="moneyInput"
              value={totalState}
              min={0}
              controls={false}
              addonAfter={money.currency_position === 'after' ? money.currency_symbol : undefined}
              addonBefore={money.currency_position === 'before' ? money.currency_symbol : undefined}
              formatter={(value) =>
                money.amountFormatter({ amount: value, currency_code: money.currency_code })
              }
            />
          </Form.Item>
        </Form.Item>
      </Col>

      <div style={{ position: 'absolute', right: '-20px', top: ' 5px' }}>
        <DeleteOutlined onClick={() => remove(field.name)} />
      </div>
    </Row>
  );
}
