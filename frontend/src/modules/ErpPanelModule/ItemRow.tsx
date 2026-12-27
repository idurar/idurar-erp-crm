import { useState, useEffect } from 'react';
import { Form, Input, InputNumber, Row, Col } from 'antd';

import { DeleteOutlined } from '@ant-design/icons';
import { useMoney } from '@/settings';
import calculate from '@/utils/calculate';
import useLanguage from '@/locale/useLanguage';

import { request } from '@/request';

import AutoCompleteAsync from '@/components/AutoCompleteAsync';
import useResponsive from '@/hooks/useResponsive';

export default function ItemRow({ field, remove, current = null, form }: any) {
  const translate = useLanguage();
  const { isMobile }: any = useResponsive();
  const [totalState, setTotal]: any = useState(undefined);
  const [price, setPrice]: any = useState(0);
  const [quantity, setQuantity]: any = useState(0);

  // Auto-filled values when a product is selected
  const [autoFill, setAutoFill]: any = useState({ itemName: '', description: '', price: '' });
  const [productInfo, setProductInfo]: any = useState(null);

  // Local controlled state for auto-fillable fields (synced to form)
  const [localItemName, setLocalItemName]: any = useState('');
  const [localDescription, setLocalDescription]: any = useState('');
  const [localPrice, setLocalPrice]: any = useState('');

  const money = useMoney();
  const updateQt = (value: any) => {
    setQuantity(value);
  };
  const updatePrice = (value: any) => {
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
  const namePath = (key: any) => ['items', field.name, key];

  // Sync local state to the form so submitted values include auto-filled data
  useEffect(() => {
    if (!form) return;
    form.setFieldValue(namePath('itemName'), localItemName || '');
    form.setFieldValue(namePath('description'), localDescription || '');
    form.setFieldValue(namePath('price'), localPrice === '' ? undefined : Number(localPrice));
  }, [localItemName, localDescription, localPrice, form, field.name]);

  useEffect(() => {
    const currentTotal = calculate.multiply(price, quantity);
    setTotal(currentTotal);
  }, [price, quantity]);

  // Resolve selected product details and auto-fill itemName / price / description
  const handleProductChange = async (productId: any) => {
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
        const product = (response.result as { _id?: string; name?: string; description?: string; price?: number }) ?? {};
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
    <Row className="item-row" gutter={[12, 12]} style={{ position: 'relative' }}>
      <Col className="gutter-row" xs={24} sm={12} md={4}>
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
      <Col className="gutter-row" xs={24} sm={12} md={4}>
        <Form.Item
          name={[field.name, 'itemName']}
          label={isMobile ? translate('Item') : undefined}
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
            onChange={(e: any) => setLocalItemName(e.target.value)}
          />
        </Form.Item>
      </Col>
      <Col className="gutter-row" xs={24} sm={24} md={4}>
        <Form.Item name={[field.name, 'description']} label={isMobile ? translate('Description') : undefined}>
          <Input
            placeholder="description Name"
            value={localDescription}
            onChange={(e: any) => setLocalDescription(e.target.value)}
          />
        </Form.Item>
      </Col>
      <Col className="gutter-row" xs={12} sm={8} md={3}>
        <Form.Item
          name={[field.name, 'quantity']}
          label={isMobile ? translate('Quantity') : undefined}
          rules={[{ required: true }]}
        >
          <InputNumber style={{ width: '100%' }} min={0} onChange={updateQt} />
        </Form.Item>
      </Col>
      <Col className="gutter-row" xs={12} sm={8} md={4}>
        <Form.Item
          name={[field.name, 'price']}
          label={isMobile ? translate('Price') : undefined}
          rules={[{ required: true }]}
        >
          <InputNumber
            className="moneyInput"
            style={{ width: '100%' }}
            onChange={(val: any) => {
              setPrice(val);
              setLocalPrice(val == null ? '' : String(val));
            }}
            min={0}
            controls={false}
            value={localPrice === '' ? undefined : Number(localPrice)}
            addonAfter={
              !isMobile && money.currency_position === 'after' ? money.currency_symbol : undefined
            }
            addonBefore={
              !isMobile && money.currency_position === 'before' ? money.currency_symbol : undefined
            }
          />
        </Form.Item>
      </Col>
      <Col className="gutter-row" xs={8} sm={8} md={5}>
        <Form.Item name={[field.name, 'total']} label={isMobile ? translate('Total') : undefined}>
          <Form.Item>
            <InputNumber
              readOnly
              className="moneyInput"
              style={{ width: '100%' }}
              value={totalState}
              min={0}
              controls={false}
              addonAfter={
                !isMobile && money.currency_position === 'after' ? money.currency_symbol : undefined
              }
              addonBefore={
                !isMobile && money.currency_position === 'before' ? money.currency_symbol : undefined
              }
              formatter={(value: any) =>
                money.amountFormatter({ amount: value, currency_code: money.currency_code })
              }
            />
          </Form.Item>
        </Form.Item>
      </Col>

      <div className="item-row-remove" style={{ position: 'absolute', right: '-20px', top: '5px' }}>
        <DeleteOutlined onClick={() => remove(field.name)} />
      </div>
    </Row>
  );
}
