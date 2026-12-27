import { Button, Space, Tag, Typography } from 'antd';
import { ArrowLeftOutlined } from '@ant-design/icons';

const { Title } = Typography;

export interface PageHeaderProps {
  onBack?: () => void;
  backIcon?: React.ReactNode;
  title?: React.ReactNode | string;
  ghost?: boolean;
  tags?: React.ReactNode;
  extra?: React.ReactNode[];
  style?: React.CSSProperties;
  children?: React.ReactNode;
}

/**
 * antd-native replacement for @ant-design/pro-layout's PageHeader.
 * Renders a back button + title + tags on the left and extra actions on the right.
 */
export default function PageHeader({
  onBack,
  backIcon,
  title,
  ghost = false,
  tags,
  extra = [],
  style,
  children,
}: PageHeaderProps) {
  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: 16,
        ...style,
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 16,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          {onBack && (
            <Button
              onClick={onBack}
              icon={backIcon || <ArrowLeftOutlined />}
              size="small"
              ghost={ghost}
            />
          )}
          {title && (
            <Title level={3} className="page-header-title" style={{ margin: 0 }}>
              {title}
            </Title>
          )}
          {tags && <div style={{ whiteSpace: 'nowrap' }}>{tags}</div>}
        </div>
        <Space className="page-header-actions" wrap>
          {extra}
        </Space>
      </div>
      {children && <div>{children}</div>}
    </div>
  );
}
