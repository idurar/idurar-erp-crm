import React, { useMemo } from 'react';
import { Badge, Empty, Input, Space, Tag } from 'antd';
import { SearchOutlined } from '@ant-design/icons';
import type { PosCategory, PosProduct } from '../types';
import ProductCard from './ProductCard';

interface CatalogPaneProps {
  menu: PosCategory[];
  activeCategory: string;
  onChangeCategory: (id: string) => void;
  search: string;
  onChangeSearch: (value: string) => void;
  currency: string;
  onAdd: (product: PosProduct) => void;
  columns: number;
  compact?: boolean;
}

const CatalogPane: React.FC<CatalogPaneProps> = ({
  menu,
  activeCategory,
  onChangeCategory,
  search,
  onChangeSearch,
  currency,
  onAdd,
  columns,
  compact,
}) => {
  const allProducts = useMemo(() => menu.flatMap((category) => category.products.map((product) => ({ ...product, __icon: category.icon }))), [menu]);

  const visible = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (term) {
      return allProducts.filter(
        (product) =>
          product.name.toLowerCase().includes(term) ||
          (product.sku || '').toLowerCase().includes(term) ||
          (product.description || '').toLowerCase().includes(term)
      );
    }
    if (activeCategory === '__all__') return allProducts;
    const category = menu.find((entry) => entry._id === activeCategory);
    return category ? category.products.map((product) => ({ ...product, __icon: category.icon })) : [];
  }, [allProducts, menu, activeCategory, search]);

  const minWidth = compact ? 110 : columns >= 5 ? 150 : columns === 4 ? 165 : 180;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', minHeight: 0 }}>
      <div style={{ padding: '12px 16px 8px' }}>
        <Input
          allowClear
          size={compact ? 'middle' : 'large'}
          prefix={<SearchOutlined />}
          placeholder="Search products or scan SKU…"
          value={search}
          onChange={(event) => onChangeSearch(event.target.value)}
        />
      </div>

      {!search && (
        <div
          style={{
            display: 'flex',
            gap: 8,
            overflowX: 'auto',
            padding: '4px 16px 12px',
            scrollbarWidth: 'thin',
          }}
        >
          <Tag.CheckableTag
            checked={activeCategory === '__all__'}
            onChange={() => onChangeCategory('__all__')}
            style={{ padding: '4px 12px', borderRadius: 16, fontSize: 13 }}
          >
            All
          </Tag.CheckableTag>
          {menu.map((category) => (
            <Tag.CheckableTag
              key={category._id}
              checked={activeCategory === category._id}
              onChange={() => onChangeCategory(category._id)}
              style={{ padding: '4px 12px', borderRadius: 16, fontSize: 13, whiteSpace: 'nowrap' }}
            >
              {category.icon} {category.name}
              <Badge count={category.products.length} size="small" style={{ marginLeft: 6 }} />
            </Tag.CheckableTag>
          ))}
        </div>
      )}

      <div style={{ flex: 1, overflow: 'auto', padding: '0 16px 16px' }}>
        {visible.length === 0 ? (
          <Empty description="No products match your search" style={{ marginTop: 60 }} />
        ) : (
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: `repeat(auto-fill, minmax(${minWidth}px, 1fr))`,
              gap: compact ? 8 : 12,
            }}
          >
            {visible.map((product) => (
              <ProductCard
                key={product._id}
                product={product}
                categoryIcon={(product as { __icon?: string }).__icon}
                currency={currency}
                compact={compact}
                onAdd={onAdd}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default CatalogPane;
