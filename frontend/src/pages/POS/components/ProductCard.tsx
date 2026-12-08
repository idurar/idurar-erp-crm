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
      styles={{ body: { padding: 0 } }}
      style={{
        borderRadius: 16,
        overflow: 'hidden',
        opacity: outOfStock ? 0.5 : 1,
        cursor: outOfStock ? 'not-allowed' : 'pointer',
        border: lowStock ? '1px solid #faad14' : undefined,
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
      }}
    >
      {/* Product image area */}
      <div
        style={{
          height: compact ? 90 : 120,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          background: outOfStock ? '#fff1f0' : 'linear-gradient(135deg, #f8f9ff 0%, #eef2ff 100%)',
          borderBottom: '1px solid #f0f0f0',
          position: 'relative',
          overflow: 'hidden',
        }}
      >
        {product.image ? (
          <img
            src={product.image}
            alt={product.name}
            style={{
              width: '100%',
              height: '100%',
              objectFit: 'cover',
              opacity: outOfStock ? 0.5 : 1,
            }}
          />
        ) : (
          <div style={{ fontSize: compact ? 34 : 44, lineHeight: 1 }}>
            {outOfStock ? '🚫' : productEmoji(product, categoryIcon)}
          </div>
        )}
        {outOfStock && (
          <div
            style={{
              position: 'absolute',
              inset: 0,
              background: 'rgba(0,0,0,0.35)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: 48,
            }}
          >
            🚫
          </div>
        )}
        {lowStock && (
          <Tag color="orange" style={{ position: 'absolute', top: 8, left: 8, zIndex: 2 }}>
            {product.availableQuantity} left
          </Tag>
        )}
      </div>

      <div style={{ padding: compact ? 8 : 12, display: 'flex', flexDirection: 'column', gap: 6, flex: 1 }}>
        <Text strong ellipsis style={{ fontSize: compact ? 12 : 14, fontWeight: 700 }} title={product.name}>
          {product.name}
        </Text>

        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: 'auto' }}>
          <span style={{ fontWeight: 800, color: '#165DFF', fontSize: compact ? 13 : 15 }}>
            {formatMoney(product.price, currency)}
          </span>
          {outOfStock ? (
            <Tag color="red" style={{ marginInlineEnd: 0 }}>
              86'd
            </Tag>
          ) : hasModifiers ? (
            <Tag color="blue" style={{ marginInlineEnd: 0 }}>
              Options
            </Tag>
          ) : (
            <button
              type="button"
              onClick={(event) => {
                event.stopPropagation();
                onAdd(product);
              }}
              style={{
                width: 36,
                height: 36,
                borderRadius: 18,
                background: '#165DFF',
                color: '#fff',
                border: 'none',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
                boxShadow: '0 2px 6px rgba(22,93,255,.35)',
              }}
            >
              <PlusOutlined />
            </button>
          )}
        </div>
      </div>
    </Card>
  );
};

export default ProductCard;
