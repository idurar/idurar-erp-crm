import React from 'react';
import { Badge, Card, Tag, Typography } from 'antd';
import { PlusOutlined } from '@ant-design/icons';
import type { PosProduct } from '../types';
import { formatMoney } from '../utils';

const { Text } = Typography;

interface ProductCardProps {
  product: PosProduct;
  categoryIcon?: string;
  currency: string;
  compact?: boolean;
  onAdd: (product: PosProduct) => void;
}

function productEmoji(product: PosProduct, categoryIcon?: string): string {
  if (categoryIcon) return categoryIcon;
  const text = `${product.name} ${product.description || ''}`.toLowerCase();
  if (/pizza|margherita|pepperoni/.test(text)) return '🍕';
  if (/coffee|latte|espresso|cappuccino|mocha|americano/.test(text)) return '☕';
  if (/tea|chai/.test(text)) return '🍵';
  if (/croissant|muffin|pastry|roll|cake|tiramisu/.test(text)) return '🥐';
  if (/cola|sprite|water|drink/.test(text)) return '🥤';
  return '🍽️';
}

const ProductCard: React.FC<ProductCardProps> = ({ product, categoryIcon, currency, compact, onAdd }) => {
  const outOfStock = Boolean(product.trackStock) && Number(product.availableQuantity) <= 0;
  const lowStock =
    Boolean(product.trackStock) &&
    !outOfStock &&
    Number(product.availableQuantity) <= Number(product.minStock || 0) &&
    Number(product.availableQuantity) > 0;
  const hasModifiers = Boolean(product.modifierGroups && product.modifierGroups.length > 0);

  return (
    <Card
      hoverable={!outOfStock}
      onClick={() => {
        if (!outOfStock) onAdd(product);
      }}
      styles={{ body: { padding: compact ? 10 : 12 } }}
      style={{
        borderRadius: 14,
        overflow: 'hidden',
        opacity: outOfStock ? 0.5 : 1,
        cursor: outOfStock ? 'not-allowed' : 'pointer',
        border: lowStock ? '1px solid #faad14' : undefined,
        position: 'relative',
        height: '100%',
      }}
    >
      <div
        style={{
          height: compact ? 72 : 96,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          fontSize: compact ? 30 : 38,
          background: outOfStock ? '#fff1f0' : 'linear-gradient(135deg, #f8f9ff 0%, #eef2ff 100%)',
          borderRadius: 10,
          marginBottom: 8,
        }}
      >
        {outOfStock ? '🚫' : productEmoji(product, categoryIcon)}
      </div>

      <Text strong ellipsis style={{ display: 'block', fontSize: compact ? 12 : 13 }} title={product.name}>
        {product.name}
      </Text>

      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: 6 }}>
        <span style={{ fontWeight: 700, color: '#165DFF', fontSize: compact ? 13 : 14 }}>
          {formatMoney(product.price, currency)}
        </span>
        {outOfStock ? (
          <Tag color="red" style={{ marginInlineEnd: 0 }}>
            86'd
          </Tag>
        ) : lowStock ? (
          <Badge status="warning" text={`${product.availableQuantity} left`} />
        ) : hasModifiers ? (
          <Tag color="blue" style={{ marginInlineEnd: 0 }}>
            Options
          </Tag>
        ) : (
          <span
            style={{
              width: 22,
              height: 22,
              borderRadius: 6,
              background: '#165DFF',
              color: '#fff',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: 12,
            }}
          >
            <PlusOutlined />
          </span>
        )}
      </div>
    </Card>
  );
};

export default ProductCard;
