import React from 'react';
import { Button, Divider, Modal, Space, Tag, Typography } from 'antd';
import { CheckCircleFilled, PrinterOutlined, PlusOutlined } from '@ant-design/icons';
import type { PosLoyalty, PosOrder } from '../types';
import { formatMoney, orderTypeLabel } from '../utils';

const { Text, Title } = Typography;

export interface SaleResult {
  invoice?: { _id: string; number?: number };
  order?: PosOrder;
  change?: number;
  paidTotal?: number;
  loyalty?: PosLoyalty;
}

interface ReceiptModalProps {
  open: boolean;
  result: SaleResult | null;
  currency: string;
  posName: string;
  receiptFooter?: string;
  printReceipt?: boolean;
  onClose: () => void;
  onNewOrder: () => void;
}

function buildReceiptHtml(result: SaleResult, currency: string, posName: string, footer?: string): string {
  const order = result.order;
  const lines = (order?.items || [])
    .map(
      (item) =>
        `<tr><td>${item.quantity}× ${item.itemName}</td><td style="text-align:right">${formatMoney(item.total, currency)}</td></tr>`
    )
    .join('');
  return `<!doctype html><html><head><meta charset="utf-8"><title>Receipt</title>
  <style>
    @page{size:80mm auto;margin:0}
    body{font-family:ui-monospace,Menlo,monospace;font-size:12px;width:72mm;margin:0 auto;padding:4mm 0;}
    h1{font-size:16px;text-align:center;margin:0 0 4px;}
    .muted{color:#777;text-align:center;margin:0 0 8px;}
    table{width:100%;border-collapse:collapse;}
    td{padding:2px 0;vertical-align:top;}
    .tot{border-top:1px dashed #999;margin-top:6px;padding-top:6px;font-weight:bold;}
    .foot{text-align:center;margin-top:10px;color:#777;}
  </style></head><body>
  <h1>${posName}</h1>
  <p class="muted">${order?.orderNumber ? `Order #${order.orderNumber}` : ''} ${orderTypeLabel(order?.orderType || '')}</p>
  <table>${lines}</table>
  <table class="tot">
    <tr><td>Subtotal</td><td style="text-align:right">${formatMoney(order?.subTotal || 0, currency)}</td></tr>
    <tr><td>Tax</td><td style="text-align:right">${formatMoney(order?.taxTotal || 0, currency)}</td></tr>
    ${order?.discount ? `<tr><td>Discount</td><td style="text-align:right">-${formatMoney(order.discount, currency)}</td></tr>` : ''}
    ${order?.tip ? `<tr><td>Tip</td><td style="text-align:right">${formatMoney(order.tip, currency)}</td></tr>` : ''}
    <tr><td>Total</td><td style="text-align:right">${formatMoney(order?.total || 0, currency)}</td></tr>
  </table>
  ${footer ? `<p class="foot">${footer}</p>` : ''}
  </body></html>`;
}

const ReceiptModal: React.FC<ReceiptModalProps> = ({ open, result, currency, posName, receiptFooter, printReceipt = true, onClose, onNewOrder }) => {
  const order = result?.order;

  const handlePrint = React.useCallback(() => {
    if (!result) return;
    const html = buildReceiptHtml(result, currency, posName, receiptFooter);
    // Hidden iframe: no popup window. The browser's print dialog is skipped
    // when Chrome/Edge runs with --kiosk-printing (default thermal printer).
    const frame = document.createElement('iframe');
    frame.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;';
    document.body.appendChild(frame);
    const doc = frame.contentWindow?.document;
    if (!doc || !frame.contentWindow) return;
    doc.open();
    doc.write(html);
    doc.close();
    setTimeout(() => {
      frame.contentWindow?.focus();
      frame.contentWindow?.print();
      setTimeout(() => frame.remove(), 1000);
    }, 250);
  }, [result, currency, posName, receiptFooter]);

  return (
    <Modal
      open={open}
      onCancel={onClose}
      footer={null}
      centered
      width={440}
      title={null}
    >
      <div style={{ textAlign: 'center', paddingTop: 8 }}>
        <CheckCircleFilled style={{ fontSize: 56, color: '#52c41a' }} />
        <Title level={3} style={{ margin: '8px 0 0' }}>
          Payment complete
        </Title>
        <Text type="secondary">
          {orderTypeLabel(order?.orderType || '')}
          {order?.orderNumber ? ` · Order #${order.orderNumber}` : ''}
        </Text>

        {result?.change ? (
          <div style={{ marginTop: 12, background: '#f6ffed', border: '1px solid #b7eb8f', borderRadius: 10, padding: 12 }}>
            <Text type="secondary">Change due</Text>
            <div style={{ fontSize: 26, fontWeight: 700, color: '#389e0d' }}>{formatMoney(result.change, currency)}</div>
          </div>
        ) : null}

        <div style={{ textAlign: 'left', marginTop: 16, background: '#fafafa', borderRadius: 10, padding: 12 }}>
          {(order?.items || []).map((item, index) => (
            <div key={index} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, marginBottom: 4 }}>
              <span>
                {item.quantity} × {item.itemName}
              </span>
              <span>{formatMoney(item.total, currency)}</span>
            </div>
          ))}
          <Divider style={{ margin: '8px 0' }} />
          <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700 }}>
            <span>Total</span>
            <span>{formatMoney(order?.total || 0, currency)}</span>
          </div>
          {result?.loyalty ? (
            <div style={{ marginTop: 8 }}>
              <Tag color="gold">
                ⭐ {result.loyalty.stamps || 0}/{result.loyalty.rewardThreshold || 9} stamps
              </Tag>
              {result.loyalty.rewardsAvailable ? <Tag color="green">{result.loyalty.rewardsAvailable} reward ready</Tag> : null}
            </div>
          ) : null}
        </div>

        <Space direction="vertical" style={{ width: '100%', marginTop: 16 }}>
          {printReceipt !== false && (
            <Button size="large" style={{ height: 56 }} icon={<PrinterOutlined />} block onClick={handlePrint}>
              Print receipt
            </Button>
          )}
          <Button type="primary" size="large" style={{ height: 64, fontSize: 18 }} icon={<PlusOutlined />} block onClick={onNewOrder}>
            Start new order
          </Button>
        </Space>
      </div>
    </Modal>
  );
};

export default ReceiptModal;
