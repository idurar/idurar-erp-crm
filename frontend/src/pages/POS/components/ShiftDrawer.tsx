import React, { useEffect, useState } from 'react';
import { Alert, Button, Divider, Drawer, InputNumber, Statistic, Typography } from 'antd';
import { ClockCircleOutlined, DollarOutlined } from '@ant-design/icons';
import type { PosShift } from '../types';
import { formatMoney } from '../utils';

const { Text, Title } = Typography;

interface ShiftDrawerProps {
  open: boolean;
  onClose: () => void;
  shift: PosShift | null;
  live: Record<string, number>;
  currency: string;
  processing?: boolean;
  onOpenShift: (openingFloat: number) => void;
  onCloseShift: (closingCash: number) => void;
}

const ShiftDrawer: React.FC<ShiftDrawerProps> = ({
  open,
  onClose,
  shift,
  live,
  currency,
  processing,
  onOpenShift,
  onCloseShift,
}) => {
  const [openingFloat, setOpeningFloat] = useState(0);
  const [closingCash, setClosingCash] = useState(0);

  useEffect(() => {
    if (open) {
      setOpeningFloat(0);
      setClosingCash(0);
    }
  }, [open]);

  return (
    <Drawer title="Cash drawer & shift" placement="right" open={open} onClose={onClose} width={420}>
      {!shift ? (
        <div>
          <Alert
            type="info"
            showIcon
            message="No open shift"
            description="Open a shift and count your starting float before taking orders."
            style={{ marginBottom: 16 }}
          />
          <Text strong>Opening float</Text>
          <InputNumber
            min={0}
            style={{ width: '100%', marginTop: 6 }}
            value={openingFloat}
            onChange={(value) => setOpeningFloat(Number(value) || 0)}
            addonAfter={currency}
          />
          <Button
            type="primary"
            block
            style={{ marginTop: 16 }}
            icon={<ClockCircleOutlined />}
            loading={processing}
            onClick={() => onOpenShift(openingFloat)}
          >
            Open shift
          </Button>
        </div>
      ) : (
        <div>
          <Alert type="success" showIcon message={`Shift open since ${new Date(shift.openedAt || Date.now()).toLocaleString()}`} style={{ marginBottom: 16 }} />
          <Title level={5} style={{ marginTop: 0 }}>
            Live totals
          </Title>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <Statistic title="Orders" value={live.orders || 0} />
            <Statistic title="Sales" value={formatMoney(live.totalSales || 0, currency)} />
            <Statistic title="Cash" value={formatMoney(live.cashSales || 0, currency)} />
            <Statistic title="Card" value={formatMoney(live.cardSales || 0, currency)} />
            <Statistic title="Mobile" value={formatMoney(live.mobileSales || 0, currency)} />
            <Statistic title="Tips" value={formatMoney(live.tips || 0, currency)} />
          </div>
          <Divider />
          <Text strong>Opening float</Text>
          <div>{formatMoney(shift.openingFloat || 0, currency)}</div>
          <Divider />
          <Text strong>Closing cash count</Text>
          <InputNumber
            min={0}
            style={{ width: '100%', marginTop: 6 }}
            value={closingCash}
            onChange={(value) => setClosingCash(Number(value) || 0)}
            addonAfter={currency}
          />
          <Text type="secondary" style={{ display: 'block', marginTop: 6, fontSize: 12 }}>
            Expected cash: {formatMoney((shift.openingFloat || 0) + (live.cashSales || 0), currency)}
          </Text>
          <Button
            danger
            type="primary"
            block
            style={{ marginTop: 16 }}
            icon={<DollarOutlined />}
            loading={processing}
            onClick={() => onCloseShift(closingCash)}
          >
            Close shift & reconcile
          </Button>
        </div>
      )}
    </Drawer>
  );
};

export default ShiftDrawer;
