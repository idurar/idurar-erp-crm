import React, { useEffect, useMemo, useState } from 'react';
import { Button, Divider, Input, InputNumber, Modal, Radio, Space, Typography } from 'antd';
import type { CartModifier, ModifierGroup, PosProduct } from '../types';
import { formatMoney } from '../utils';

const { Text } = Typography;

interface ModifierModalProps {
  product: PosProduct | null;
  currency: string;
  open: boolean;
  initial?: { quantity?: number; modifiers?: CartModifier[]; note?: string } | null;
  onCancel: () => void;
  onConfirm: (payload: { product: PosProduct; quantity: number; modifiers: CartModifier[]; note: string }) => void;
}

function defaultSelections(groups: ModifierGroup[]): Record<string, string[]> {
  const selections: Record<string, string[]> = {};
  for (const group of groups) {
    const preset = group.options.find((option) => option.isDefault);
    if (group.multiple) {
      selections[group.name] = preset ? [preset.name] : [];
    } else if (preset) {
      selections[group.name] = [preset.name];
    } else if (group.required && group.options.length > 0) {
      selections[group.name] = [group.options[0].name];
    } else {
      selections[group.name] = [];
    }
  }
  return selections;
}

function selectionsFromModifiers(groups: ModifierGroup[], modifiers?: CartModifier[]): Record<string, string[]> {
  if (!modifiers || modifiers.length === 0) return defaultSelections(groups);
  const selections: Record<string, string[]> = {};
  for (const group of groups) {
    selections[group.name] = modifiers.filter((m) => m.group === group.name).map((m) => m.option);
  }
  return selections;
}

const ModifierModal: React.FC<ModifierModalProps> = ({ product, currency, open, initial, onCancel, onConfirm }) => {
  const groups = product?.modifierGroups || [];
  const [selections, setSelections] = useState<Record<string, string[]>>({});
  const [quantity, setQuantity] = useState(1);
  const [note, setNote] = useState('');

  useEffect(() => {
    if (open && product) {
      setSelections(selectionsFromModifiers(groups, initial?.modifiers));
      setQuantity(initial?.quantity && initial.quantity > 0 ? initial.quantity : 1);
      setNote(initial?.note || '');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, product?._id]);

  const unitPrice = useMemo(() => {
    if (!product) return 0;
    let price = Number(product.price) || 0;
    for (const group of groups) {
      const chosen = selections[group.name] || [];
      for (const name of chosen) {
        const option = group.options.find((o) => o.name === name);
        if (option) price += Number(option.priceDelta) || 0;
      }
    }
    return Math.round((price + Number.EPSILON) * 100) / 100;
  }, [product, groups, selections]);

  const toggle = (group: ModifierGroup, name: string) => {
    setSelections((prev) => {
      const current = prev[group.name] || [];
      if (group.multiple) {
        if (current.includes(name)) {
          return { ...prev, [group.name]: current.filter((n) => n !== name) };
        }
        const max = group.max || group.options.length;
        if (current.length >= max) return prev;
        return { ...prev, [group.name]: [...current, name] };
      }
      return { ...prev, [group.name]: [name] };
    });
  };

  const missingRequired = groups.filter(
    (group) => group.required && (selections[group.name] || []).length === 0
  );

  const handleConfirm = () => {
    if (!product) return;
    const modifiers: CartModifier[] = [];
    for (const group of groups) {
      for (const name of selections[group.name] || []) {
        const option = group.options.find((o) => o.name === name);
        modifiers.push({
          group: group.name,
          option: name,
          priceDelta: Number(option?.priceDelta) || 0,
        });
      }
    }
    onConfirm({ product, quantity, modifiers, note });
  };

  return (
    <Modal
      open={open}
      onCancel={onCancel}
      title={product?.name}
      width={520}
      centered
      footer={
        <Space style={{ width: '100%', justifyContent: 'space-between' }}>
          <Space>
            <Text type="secondary">Qty</Text>
            <InputNumber min={1} value={quantity} onChange={(value) => setQuantity(Number(value) || 1)} />
          </Space>
          <Button
            type="primary"
            size="large"
            disabled={missingRequired.length > 0}
            onClick={handleConfirm}
          >
            Add {formatMoney(unitPrice * quantity, currency)}
          </Button>
        </Space>
      }
    >
      {product?.description && (
        <Text type="secondary" style={{ display: 'block', marginBottom: 12 }}>
          {product.description}
        </Text>
      )}

      {groups.map((group) => (
        <div key={group.name} style={{ marginBottom: 16 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
            <Text strong>
              {group.name}
              {group.required ? <span style={{ color: '#ff4d4f' }}> *</span> : null}
            </Text>
            <Text type="secondary" style={{ fontSize: 12 }}>
              {group.multiple ? `Choose up to ${group.max || group.options.length}` : 'Choose 1'}
            </Text>
          </div>
          {group.multiple ? (
            <Space wrap>
              {group.options.map((option) => {
                const active = (selections[group.name] || []).includes(option.name);
                return (
                  <Button
                    key={option.name}
                    type={active ? 'primary' : 'default'}
                    onClick={() => toggle(group, option.name)}
                    size="small"
                  >
                    {option.name}
                    {option.priceDelta ? ` (${option.priceDelta > 0 ? '+' : ''}${option.priceDelta})` : ''}
                  </Button>
                );
              })}
            </Space>
          ) : (
            <Radio.Group
              value={(selections[group.name] || [])[0]}
              onChange={(event) => toggle(group, event.target.value as string)}
              style={{ width: '100%' }}
            >
              <Space direction="vertical" style={{ width: '100%' }}>
                {group.options.map((option) => (
                  <Radio key={option.name} value={option.name} style={{ width: '100%' }}>
                    {option.name}
                    {option.priceDelta ? (
                      <Text type="secondary" style={{ marginLeft: 6 }}>
                        {option.priceDelta > 0 ? '+' : ''}
                        {formatMoney(option.priceDelta, currency)}
                      </Text>
                    ) : null}
                  </Radio>
                ))}
              </Space>
            </Radio.Group>
          )}
        </div>
      ))}

      <Divider style={{ margin: '12px 0' }} />
      <Input.TextArea
        rows={2}
        placeholder="Kitchen note (e.g. no onions, extra hot)"
        value={note}
        onChange={(event) => setNote(event.target.value)}
      />
    </Modal>
  );
};

export default ModifierModal;
