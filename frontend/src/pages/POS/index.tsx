import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  Badge,
  Button,
  Card,
  Divider,
  Drawer,
  Empty,
  List,
  Modal,
  Segmented,
  Space,
  Spin,
  Steps,
  Tabs,
  Tag,
  Tooltip,
  Typography,
  notification,
} from 'antd';
import {
  AppstoreOutlined,
  BarChartOutlined,
  ClockCircleOutlined,
  CoffeeOutlined,
  HomeOutlined,
  PauseCircleOutlined,
  PieChartOutlined,
  ReloadOutlined,
  ShopOutlined,
  TableOutlined,
  ThunderboltOutlined,
  WifiOutlined,
} from '@ant-design/icons';
import type { CartItem, CartModifier, PosCategory, PosEntity, PosLoyalty, PosOrder, PosProduct, PosShift, PosTable, SalePaymentLine } from './types';
import { posApi, posOffline } from './posApi';
import { usePosMedia } from './usePosMedia';
import { cartCount, computeTotals, formatMoney, modifierKey, orderTypeLabel, round2 } from './utils';
import CatalogPane from './components/CatalogPane';
import ModifierModal from './components/ModifierModal';
import CartPanel from './components/CartPanel';
import CheckoutDrawer from './components/CheckoutDrawer';
import ReceiptModal, { type SaleResult } from './components/ReceiptModal';
import TablePicker from './components/TablePicker';
import ShiftDrawer from './components/ShiftDrawer';
import PreviousOrdersDrawer from './components/PreviousOrdersDrawer';
import OrderDetailModal from './components/OrderDetailModal';
import OrderHistoryPanel from './components/OrderHistoryPanel';

const { Text, Title } = Typography;

const POS: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const media = usePosMedia();
  const [searchParams] = useSearchParams();
  const appliedTableParam = useRef<string | null>(null);

  const [pos, setPos] = useState<PosEntity | null>(null);
  const [menu, setMenu] = useState<PosCategory[]>([]);
  const [tables, setTables] = useState<PosTable[]>([]);
  const [openShift, setOpenShift] = useState<PosShift | null>(null);
  const [loading, setLoading] = useState(true);
  const [processing, setProcessing] = useState(false);

  const [cart, setCart] = useState<CartItem[]>([]);
  const [activeCategory, setActiveCategory] = useState<string>('__all__');
  const [search, setSearch] = useState('');
  const [orderType, setOrderType] = useState<'dine_in' | 'takeaway' | 'delivery'>('dine_in');
  const [tableId, setTableId] = useState<string | undefined>();

  const [rightPanelTab, setRightPanelTab] = useState<'current' | 'history'>('current');
  const [historyOrders, setHistoryOrders] = useState<PosOrder[]>([]);

  const [tip, setTip] = useState(0);
  const [discount, setDiscount] = useState(0);
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [notes, setNotes] = useState('');
  const [loyalty, setLoyalty] = useState<PosLoyalty | null>(null);

  const [modifierProduct, setModifierProduct] = useState<PosProduct | null>(null);
  const [editingItem, setEditingItem] = useState<CartItem | null>(null);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [receipt, setReceipt] = useState<SaleResult | null>(null);
  const [receiptOpen, setReceiptOpen] = useState(false);
  const [tablePickerOpen, setTablePickerOpen] = useState(false);
  const [shiftOpen, setShiftOpen] = useState(false);
  const [previousOpen, setPreviousOpen] = useState(false);
  const [previousOrders, setPreviousOrders] = useState<PosOrder[]>([]);
  const [heldOrders, setHeldOrders] = useState<PosOrder[]>([]);
  const [previousActiveKey, setPreviousActiveKey] = useState<'open' | 'history'>('open');
  const [viewOpen, setViewOpen] = useState(false);
  const [viewOrder, setViewOrder] = useState<PosOrder | null>(null);
  const [tabletCartOpen, setTabletCartOpen] = useState(false);
  const [mobileStep, setMobileStep] = useState(0);
  const [shiftReport, setShiftReport] = useState<Record<string, number>>({});
  const [offlineCount, setOfflineCount] = useState(posOffline.count());
  const [activeOrderId, setActiveOrderId] = useState<string | undefined>();
  const [sendingKitchen, setSendingKitchen] = useState(false);

  const ticketLocked = Boolean(activeOrderId);

  const currency = pos?.config?.currency || 'USD';
  const taxRate = Number(pos?.config?.taxRate) || 0;
  const serviceChargeRate = Number(pos?.config?.serviceChargeRate) || 0;

  const totals = useMemo(
    () => computeTotals(cart, { taxRate, serviceChargeRate, discount, tip }),
    [cart, taxRate, serviceChargeRate, discount, tip]
  );

  const fetchData = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    try {
      const [data, held] = await Promise.all([
        posApi.getMenu(id),
        posApi.listOrdersQuery(id, { status: 'held,open', limit: 50 }).catch(() => [] as PosOrder[]),
      ]);
      setPos(data.pos);
      setMenu(data.menu || []);
      setTables(data.tables || []);
      setOpenShift(data.openShift || null);
      setHeldOrders(held);
    } catch (error) {
      notification.error({ message: 'Failed to load POS', description: (error as Error).message });
    } finally {
      setLoading(false);
    }
  }, [id]);

  const loadHistoryOrders = useCallback(async () => {
    if (!id) return;
    try {
      const orders = await posApi.listOrdersQuery(id, { status: 'completed,served,ready', limit: 50 });
      setHistoryOrders(orders);
    } catch {
      setHistoryOrders([]);
    }
  }, [id]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // Honor a table selection passed from the floor-plan page (apply once).
  useEffect(() => {
    const tableParam = searchParams.get('table');
    if (!tableParam) return;
    if (appliedTableParam.current === tableParam) return;
    if (tables.some((table) => table._id === tableParam)) {
      appliedTableParam.current = tableParam;
      setTableId(tableParam);
      setOrderType('dine_in');
    }
  }, [searchParams, tables]);

  // Offline queue: flush when connectivity returns.
  useEffect(() => {
    const sync = async () => {
      if (posOffline.count() === 0) return;
      const result = await posOffline.flush();
      setOfflineCount(result.remaining);
      if (result.synced > 0) {
        notification.success({ message: `Synced ${result.synced} offline sale(s)` });
        fetchData();
      }
    };
    sync();
    window.addEventListener('online', sync);
    return () => window.removeEventListener('online', sync);
  }, [fetchData]);

  const tableLabel = useMemo(() => {
    const table = tables.find((entry) => entry._id === tableId);
    return table?.name;
  }, [tables, tableId]);

  const addLine = (product: PosProduct, quantity: number, modifiers: CartModifier[], note: string, replaceKey?: string) => {
    const unitPrice = round2(product.price + modifiers.reduce((sum, m) => sum + (Number(m.priceDelta) || 0), 0));
    const key = `${product._id}|${modifierKey(modifiers)}`;
    setCart((prev) => {
      if (replaceKey) {
        return prev.map((item) =>
          item.key === replaceKey ? { ...item, product, quantity, modifiers, note, unitPrice, key } : item
        );
      }
      const existing = prev.find((item) => item.key === key);
      if (existing) {
        return prev.map((item) => (item.key === key ? { ...item, quantity: item.quantity + quantity } : item));
      }
      return [...prev, { key, product, quantity, modifiers, note, unitPrice }];
    });
  };

  const handleAddProduct = (product: PosProduct) => {
    if (ticketLocked) {
      notification.info({ message: 'Ticket sent to kitchen', description: 'Start a new order to add more items.' });
      return;
    }
    if (product.modifierGroups && product.modifierGroups.length > 0) {
      setEditingItem(null);
      setModifierProduct(product);
      return;
    }
    addLine(product, 1, [], '');
  };

  const handleEditItem = (item: CartItem) => {
    if (ticketLocked) {
      notification.info({ message: 'Ticket sent to kitchen', description: 'Items can no longer be edited.' });
      return;
    }
    setEditingItem(item);
    setModifierProduct(item.product);
  };

  const handleModifierConfirm = (payload: {
    product: PosProduct;
    quantity: number;
    modifiers: CartModifier[];
    note: string;
  }) => {
    addLine(payload.product, payload.quantity, payload.modifiers, payload.note, editingItem?.key);
    setModifierProduct(null);
    setEditingItem(null);
  };

  const incItem = (item: CartItem) => {
    if (ticketLocked) return;
    setCart((prev) => prev.map((entry) => (entry.key === item.key ? { ...entry, quantity: entry.quantity + 1 } : entry)));
  };
  const decItem = (item: CartItem) => {
    if (ticketLocked) return;
    setCart((prev) =>
      prev
        .map((entry) => (entry.key === item.key ? { ...entry, quantity: entry.quantity - 1 } : entry))
        .filter((entry) => entry.quantity > 0)
    );
  };
  const removeItem = (item: CartItem) => {
    if (ticketLocked) return;
    setCart((prev) => prev.filter((entry) => entry.key !== item.key));
  };
  const clearCart = () => {
    setCart([]);
    setTip(0);
    setDiscount(0);
    setCustomerName('');
    setCustomerPhone('');
    setNotes('');
    setLoyalty(null);
    setActiveOrderId(undefined);
  };

  const buildItemsPayload = () =>
    cart.map((item) => ({
      productId: item.product._id,
      quantity: item.quantity,
      modifiers: item.modifiers,
      note: item.note,
    }));

  const handleHold = async () => {
    if (!id || cart.length === 0) return;
    setProcessing(true);
    try {
      await posApi.holdOrder(id, {
        orderType,
        tableId,
        customerName,
        customerPhone,
        items: buildItemsPayload(),
        tip,
        discount,
        notes,
      });
      notification.success({ message: 'Order parked. You can resume it from open tabs.' });
      clearCart();
      setTabletCartOpen(false);
      fetchData();
    } catch (error) {
      notification.error({ message: 'Failed to hold order', description: (error as Error).message });
    } finally {
      setProcessing(false);
    }
  };

  const handleUnsend = async () => {
    if (!id || !activeOrderId) return;
    setProcessing(true);
    try {
      await posApi.updateOrderStatus(id, activeOrderId, { status: 'held', kitchenStatus: 'pending' });
      setActiveOrderId(undefined);
      notification.success({ message: 'Ticket returned to cart' });
      fetchData();
    } catch (error) {
      notification.error({ message: 'Failed to unsend ticket', description: (error as Error).message });
    } finally {
      setProcessing(false);
    }
  };

  const handleSendToKitchen = async () => {
    if (!id || cart.length === 0 || ticketLocked) return;
    setSendingKitchen(true);
    try {
      const order = await posApi.createKitchenOrder(id, {
        orderType,
        tableId,
        customerName,
        customerPhone,
        items: buildItemsPayload(),
        tip,
        discount,
        notes,
      });
      setActiveOrderId(order._id);
      notification.success({ message: `Ticket #${order.orderNumber || ''} sent to kitchen` });
      fetchData();
    } catch (error) {
      notification.error({ message: 'Failed to send to kitchen', description: (error as Error).message });
    } finally {
      setSendingKitchen(false);
    }
  };

  const handleConfirmSale = async (payment: { method: string; payments: SalePaymentLine[]; cashTendered: number }) => {
    if (!id || cart.length === 0) return;
    const payload = {
      orderType,
      tableId,
      orderId: activeOrderId,
      customerName,
      customerPhone,
      items: buildItemsPayload(),
      payments: payment.payments,
      paymentMethod: payment.method,
      cashTendered: payment.cashTendered,
      tip,
      discount,
      notes,
    };

    setProcessing(true);
    try {
      const result = await posApi.processSale(id, payload);
      setReceipt(result);
      setReceiptOpen(true);
      setCheckoutOpen(false);
      setTabletCartOpen(false);
      clearCart();
      setMobileStep(0);
      fetchData();
    } catch (error) {
      const offline = typeof navigator !== 'undefined' && !navigator.onLine;
      if (offline) {
        posOffline.enqueue(id, payload);
        setOfflineCount(posOffline.count());
        notification.warning({
          message: 'Saved offline',
          description: 'No connection. The sale is queued and will sync automatically.',
        });
        setCheckoutOpen(false);
        clearCart();
      } else {
        notification.error({ message: 'Sale failed', description: (error as Error).message });
      }
    } finally {
      setProcessing(false);
    }
  };

  const openHeldOrders = async () => {
    if (!id) return;
    setPreviousOpen(true);
    setPreviousActiveKey('open');
    try {
      const orders = await posApi.listOrdersQuery(id, { status: 'held,open,preparing,completed,served,ready', limit: 50 });
      setPreviousOrders(orders);
    } catch {
      setPreviousOrders([]);
    }
  };

  const resumeOrder = async (order: PosOrder) => {
    if (!id) return;
    // Only cancel parked (held/open) tickets. A kitchen ticket ('preparing')
    // is loaded straight into the register so it can be settled by Charge.
    if (order.status !== 'preparing') {
      try {
        await posApi.cancelOrder(id, order._id);
      } catch {
        // Non-fatal; continue to load the cart.
      }
    }
    setActiveOrderId(order._id);

    const items: CartItem[] = (order.items || []).map((item, index) => {
      const productId = typeof item.product === 'string' ? item.product : item.product?._id || `tmp-${index}`;
      const modifiers = (item.modifiers || []).map((m) => ({
        group: m.group || '',
        option: m.option || '',
        priceDelta: Number(m.priceDelta) || 0,
      }));
      return {
        key: `${productId}|${modifierKey(modifiers)}|res-${index}`,
        product: {
          _id: productId,
          name: item.itemName,
          price: item.basePrice ?? item.price,
        },
        quantity: item.quantity,
        modifiers,
        note: item.note || '',
        unitPrice: item.price,
      };
    });
    setCart(items);
    setOrderType(order.orderType || 'dine_in');
    setTableId(typeof order.table === 'string' ? order.table : order.table?._id);
    setCustomerName(order.customer?.name || '');
    setCustomerPhone(order.customer?.phone || '');
    setNotes(order.notes || '');
    setPreviousOpen(false);
    setMobileStep(1);
    fetchData();
  };

  const cancelHeld = async (order: PosOrder) => {
    if (!id) return;
    try {
      await posApi.cancelOrder(id, order._id);
      setPreviousOrders((prev) => prev.filter((entry) => entry._id !== order._id));
      fetchData();
    } catch (error) {
      notification.error({ message: 'Failed to cancel order', description: (error as Error).message });
    }
  };

  const openPreviousOrders = async () => {
    if (!id) return;
    setPreviousOpen(true);
    setPreviousActiveKey('history');
    try {
      const orders = await posApi.listOrdersQuery(id, { status: 'held,open,preparing,completed,served,ready', limit: 50 });
      setPreviousOrders(orders);
    } catch {
      setPreviousOrders([]);
    }
  };

  const handleViewOrder = (order: PosOrder) => {
    setViewOrder(order);
    setViewOpen(true);
  };

  const handleEditPreviousOrder = async (order: PosOrder) => {
    if (!id) return;
    // Load the previous order back into the register so it can be edited
    // and re-sent as a new sale. The original completed order is left intact.
    setActiveOrderId(order._id);

    const items: CartItem[] = (order.items || []).map((item, index) => {
      const productId = typeof item.product === 'string' ? item.product : item.product?._id || `tmp-${index}`;
      const modifiers = (item.modifiers || []).map((m) => ({
        group: m.group || '',
        option: m.option || '',
        priceDelta: Number(m.priceDelta) || 0,
      }));
      return {
        key: `${productId}|${modifierKey(modifiers)}|prev-${index}`,
        product: {
          _id: productId,
          name: item.itemName,
          price: item.basePrice ?? item.price,
        },
        quantity: item.quantity,
        modifiers,
        note: item.note || '',
        unitPrice: item.price,
      };
    });
    setCart(items);
    setOrderType(order.orderType || 'dine_in');
    setTableId(typeof order.table === 'string' ? order.table : order.table?._id);
    setCustomerName(order.customer?.name || '');
    setCustomerPhone(order.customer?.phone || '');
    setNotes(order.notes || '');
    setTip(order.tip || 0);
    setDiscount(order.discount || 0);
    setPreviousOpen(false);
    setViewOpen(false);
    setMobileStep(1);
    fetchData();
    notification.info({
      message: 'Order loaded for editing',
      description: 'Modify items if needed, then Charge to re-send.',
    });
  };

  const handleCancelPreviousOrder = async (order: PosOrder) => {
    if (!id) return;
    try {
      await posApi.cancelOrder(id, order._id);
      setPreviousOrders((prev) => prev.filter((entry) => entry._id !== order._id));
      setViewOpen(false);
      fetchData();
      notification.success({ message: 'Order cancelled' });
    } catch (error) {
      notification.error({ message: 'Failed to cancel order', description: (error as Error).message });
    }
  };

  const lookupLoyalty = async (query: string) => {
    if (!id || !query) return;
    try {
      const result = await posApi.lookupCustomer(id, query);
      const found = result.loyalty || (result.client
        ? {
            _id: result.client._id,
            name: result.client.name,
            phone: result.client.phone,
            stamps: 0,
            rewardThreshold: 9,
            rewardsAvailable: 0,
          }
        : null);
      if (found) {
        setLoyalty(found);
        setCustomerName(found.name || '');
        setCustomerPhone(found.phone || '');
        notification.success({ message: `Found ${found.name || 'customer'}` });
      } else {
        setLoyalty(null);
        notification.info({ message: 'No customer found. A new loyalty card will be created on checkout.' });
      }
    } catch (error) {
      notification.error({ message: 'Lookup failed', description: (error as Error).message });
    }
  };

  const openShiftDrawer = async () => {
    setShiftOpen(true);
    if (!id) return;
    try {
      const report = await posApi.getShiftReport(id);
      setOpenShift(report.openShift);
      setShiftReport(report.live || {});
    } catch {
      setShiftReport({});
    }
  };

  const doOpenShift = async (openingFloat: number) => {
    if (!id) return;
    setProcessing(true);
    try {
      const shift = await posApi.openShift(id, openingFloat);
      setOpenShift(shift);
      notification.success({ message: 'Shift opened' });
      setShiftOpen(false);
    } catch (error) {
      notification.error({ message: 'Failed to open shift', description: (error as Error).message });
    } finally {
      setProcessing(false);
    }
  };

  const doCloseShift = async (closingCash: number) => {
    if (!id || !openShift) return;
    setProcessing(true);
    try {
      const shift = await posApi.closeShift(id, openShift._id, closingCash);
      setOpenShift(null);
      setShiftOpen(false);
      Modal.success({
        title: 'Shift closed',
        content: (
          <div>
            <div>Total sales: {formatMoney(shift.totalSales || 0, currency)}</div>
            <div>Cash: {formatMoney(shift.cashSales || 0, currency)}</div>
            <div>Card: {formatMoney(shift.cardSales || 0, currency)}</div>
            <div>Difference: {formatMoney(shift.difference || 0, currency)}</div>
          </div>
        ),
      });
    } catch (error) {
      notification.error({ message: 'Failed to close shift', description: (error as Error).message });
    } finally {
      setProcessing(false);
    }
  };

  const initialize = async (type: string) => {
    if (!id) return;
    setProcessing(true);
    try {
      await posApi.initializeSample(id, type);
      notification.success({ message: 'Sample menu created' });
      fetchData();
    } catch (error) {
      notification.error({ message: 'Failed to initialize', description: (error as Error).message });
    } finally {
      setProcessing(false);
    }
  };

  const handleNewOrder = () => {
    setReceiptOpen(false);
    setReceipt(null);
    setMobileStep(0);
    fetchData();
  };

  const cartProps = {
    cart,
    totals,
    currency,
    orderType,
    tableLabel,
    loyalty,
    onInc: incItem,
    onDec: decItem,
    onRemove: removeItem,
    onEdit: handleEditItem,
    onClear: clearCart,
    onCheckout: () => setCheckoutOpen(true),
    onHold: handleHold,
    onSendToKitchen: handleSendToKitchen,
    sentToKitchen: ticketLocked,
    onUnsend: handleUnsend,
    processing: processing || sendingKitchen,
  };

  if (loading) {
    return (
      <div style={{ display: 'flex', height: '70vh', alignItems: 'center', justifyContent: 'center' }}>
        <Spin size="large" tip="Loading POS…" />
      </div>
    );
  }

  if (!pos) {
    return (
      <div style={{ padding: 24 }}>
        <Empty description="POS not found">
          <Button type="primary" onClick={() => navigate('/pos')}>
            Back to POS list
          </Button>
        </Empty>
      </div>
    );
  }

  if (menu.length === 0) {
    return (
      <div style={{ padding: 24, maxWidth: 720, margin: '0 auto' }}>
        <Card style={{ borderRadius: 14 }}>
          <Title level={3} style={{ marginTop: 0 }}>
            {pos.name} is empty
          </Title>
          <Text type="secondary">Initialize a sample menu to start selling, or add products under Products.</Text>
          <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginTop: 20 }}>
            <Button type="primary" size="large" icon={<CoffeeOutlined />} loading={processing} onClick={() => initialize('coffee_shop')}>
              ☕ Coffee shop menu
            </Button>
            <Button type="primary" size="large" icon={<PieChartOutlined />} loading={processing} onClick={() => initialize('pizza')}>
              🍕 Pizza menu
            </Button>
            <Button size="large" onClick={() => navigate('/product')}>
              Manage products
            </Button>
          </div>
        </Card>
      </div>
    );
  }

  const header = (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 12,
        padding: '10px 16px',
        background: '#0b1b3a',
        color: '#fff',
        flexWrap: 'wrap',
      }}
    >
      <Space size={10} wrap>
        <Tooltip title="Back to POS list">
          <Button type="text" style={{ color: '#fff' }} icon={<HomeOutlined />} onClick={() => navigate('/pos')} />
        </Tooltip>
        <Text strong style={{ color: '#fff', fontSize: 16 }}>
          {pos.name}
        </Text>
        <Tag color={pos.type === 'pizza' ? 'red' : 'orange'}>
          {pos.type === 'pizza' ? '🍕 Pizza' : '☕ Coffee'}
        </Tag>
        {offlineCount > 0 && (
          <Tag icon={<WifiOutlined />} color="gold">
            {offlineCount} queued
          </Tag>
        )}
      </Space>

      <Space size={8} wrap>
        <Segmented
          value={orderType}
          onChange={(value) => setOrderType(value as 'dine_in' | 'takeaway' | 'delivery')}
          options={[
            { label: 'Dine-in', value: 'dine_in' },
            { label: 'Takeaway', value: 'takeaway' },
            { label: 'Delivery', value: 'delivery' },
          ]}
        />
        {orderType === 'dine_in' && (
          <Button
            icon={<TableOutlined />}
            onClick={() => setTablePickerOpen(true)}
            style={{ background: '#1d2f57', color: '#fff', borderColor: '#2b3f6b' }}
          >
            {tableLabel || 'Table'}
          </Button>
        )}
        <Tooltip title="Open tabs / held orders">
          <Badge count={heldOrders.length} size="small">
            <Button
              icon={<PauseCircleOutlined />}
              onClick={openHeldOrders}
              style={{ background: '#1d2f57', color: '#fff', borderColor: '#2b3f6b' }}
            >
              Held
            </Button>
          </Badge>
        </Tooltip>
        <Tooltip title="Previous orders">
          <Badge count={previousOrders.length} size="small">
            <Button
              icon={<ReloadOutlined />}
              onClick={openPreviousOrders}
              style={{ background: '#1d2f57', color: '#fff', borderColor: '#2b3f6b' }}
            >
              Previous
            </Button>
          </Badge>
        </Tooltip>
        <Tooltip title="Cash drawer & shift">
          <Badge dot={!openShift} color="red">
            <Button
              icon={<ClockCircleOutlined />}
              onClick={openShiftDrawer}
              style={{ background: '#1d2f57', color: '#fff', borderColor: '#2b3f6b' }}
            >
              Shift
            </Button>
          </Badge>
        </Tooltip>
        <Tooltip title="Kitchen display">
          <Button
            icon={<ThunderboltOutlined />}
            onClick={() => navigate(`/pos/${id}/kds`)}
            style={{ background: '#1d2f57', color: '#fff', borderColor: '#2b3f6b' }}
          />
        </Tooltip>
        <Tooltip title="Floor plan">
          <Button
            icon={<AppstoreOutlined />}
            onClick={() => navigate(`/pos/${id}/tables`)}
            style={{ background: '#1d2f57', color: '#fff', borderColor: '#2b3f6b' }}
          />
        </Tooltip>
        <Tooltip title="Reports">
          <Button
            icon={<BarChartOutlined />}
            onClick={() => navigate(`/pos/${id}/reports`)}
            style={{ background: '#1d2f57', color: '#fff', borderColor: '#2b3f6b' }}
          />
        </Tooltip>
        <Tooltip title="Refresh menu & stock">
          <Button type="text" style={{ color: '#fff' }} icon={<ReloadOutlined />} onClick={fetchData} />
        </Tooltip>
      </Space>
    </div>
  );

  let body: React.ReactNode = null;

  if (media === 'desktop') {
    body = (
      <div style={{ flex: 1, display: 'flex', minHeight: 0 }}>
        <div style={{ flex: 1, minWidth: 0, background: '#f5f7fb' }}>
          <CatalogPane
            menu={menu}
            activeCategory={activeCategory}
            onChangeCategory={setActiveCategory}
            search={search}
            onChangeSearch={setSearch}
            currency={currency}
            onAdd={handleAddProduct}
            columns={4}
          />
        </div>
        <div style={{ width: 380, borderLeft: '1px solid #e5e9f2', minHeight: 0, display: 'flex', flexDirection: 'column' }}>
          <Tabs
            activeKey={rightPanelTab}
            onChange={(key) => {
              setRightPanelTab(key as 'current' | 'history');
              if (key === 'history') loadHistoryOrders();
            }}
            tabBarExtraContent={
              (() => {
                const count = historyOrders.length + heldOrders.length;
                return count > 0 ? <Badge count={count} size="small" /> : null;
              })()
            }
          >
            <Tabs.TabPane tab="Current Order" key="current">
              <div style={{ flex: 1, minHeight: 0, overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
                <CartPanel {...cartProps} />
              </div>
            </Tabs.TabPane>
            <Tabs.TabPane tab="Order History" key="history">
              <OrderHistoryPanel orders={historyOrders} heldOrders={heldOrders} currency={currency} onResume={resumeOrder} onView={handleViewOrder} onCancel={cancelHeld} />
            </Tabs.TabPane>
          </Tabs>
        </div>
      </div>
    );
  } else if (media === 'tablet') {
    body = (
      <div style={{ flex: 1, minHeight: 0, background: '#f5f7fb' }}>
        <CatalogPane
          menu={menu}
          activeCategory={activeCategory}
          onChangeCategory={setActiveCategory}
          search={search}
          onChangeSearch={setSearch}
          currency={currency}
          onAdd={handleAddProduct}
          columns={3}
        />
        <div style={{ position: 'fixed', right: 20, bottom: 24, zIndex: 20 }}>
          <Button
            type="primary"
            size="large"
            icon={<ShopOutlined />}
            onClick={() => setTabletCartOpen(true)}
            style={{ height: 56, borderRadius: 28, paddingInline: 22, boxShadow: '0 8px 24px rgba(22,93,255,.35)' }}
          >
            {cartCount(cart)} items · {formatMoney(totals.total, currency)}
          </Button>
        </div>
      </div>
    );
  } else {
    body = (
      <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', background: '#f5f7fb' }}>
        <Steps
          size="small"
          current={receiptOpen ? 3 : mobileStep === 0 ? 0 : 1}
          items={[{ title: 'Menu' }, { title: 'Cart' }, { title: 'Pay' }, { title: 'Done' }]}
          style={{ padding: '10px 16px', background: '#fff' }}
        />
        <div style={{ flex: 1, minHeight: 0 }}>
          {mobileStep === 0 ? (
            <CatalogPane
              menu={menu}
              activeCategory={activeCategory}
              onChangeCategory={setActiveCategory}
              search={search}
              onChangeSearch={setSearch}
              currency={currency}
              onAdd={handleAddProduct}
              columns={2}
              compact
            />
          ) : (
            <CartPanel {...cartProps} compact />
          )}
        </div>
        <div
          style={{
            position: 'sticky',
            bottom: 0,
            background: '#fff',
            borderTop: '1px solid #e5e9f2',
            padding: '10px 16px',
            display: 'flex',
            gap: 10,
            alignItems: 'center',
          }}
        >
          <div style={{ flex: 1 }}>
            <Text type="secondary" style={{ fontSize: 12 }}>
              {cartCount(cart)} items
            </Text>
            <div style={{ fontWeight: 700, fontSize: 18 }}>{formatMoney(totals.total, currency)}</div>
          </div>
          {mobileStep === 0 ? (
            <Button type="primary" size="large" disabled={cart.length === 0} onClick={() => setMobileStep(1)}>
              View order →
            </Button>
          ) : (
            <Button type="primary" size="large" disabled={cart.length === 0} onClick={() => setCheckoutOpen(true)}>
              Pay {formatMoney(totals.total, currency)}
            </Button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div style={{ height: '100%', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
      {header}
      {body}

      <ModifierModal
        product={modifierProduct}
        currency={currency}
        open={Boolean(modifierProduct)}
        initial={
          editingItem
            ? { quantity: editingItem.quantity, modifiers: editingItem.modifiers, note: editingItem.note }
            : null
        }
        onCancel={() => {
          setModifierProduct(null);
          setEditingItem(null);
        }}
        onConfirm={handleModifierConfirm}
      />

      <CheckoutDrawer
        open={checkoutOpen}
        onClose={() => setCheckoutOpen(false)}
        media={media}
        currency={currency}
        cart={cart}
        totals={totals}
        orderType={orderType}
        onChangeOrderType={setOrderType}
        tables={tables}
        tableId={tableId}
        onChangeTable={setTableId}
        tip={tip}
        onChangeTip={setTip}
        tipPercentages={pos.config?.tipPercentages}
        discount={discount}
        onChangeDiscount={setDiscount}
        customerName={customerName}
        onChangeCustomerName={setCustomerName}
        customerPhone={customerPhone}
        onChangeCustomerPhone={setCustomerPhone}
        notes={notes}
        onChangeNotes={setNotes}
        loyalty={loyalty}
        onLookupLoyalty={lookupLoyalty}
        onClearLoyalty={() => setLoyalty(null)}
        onConfirm={handleConfirmSale}
        processing={processing}
      />

      <ReceiptModal
        open={receiptOpen}
        result={receipt}
        currency={currency}
        posName={pos.name}
        receiptFooter={pos.config?.receiptFooter}
        printReceipt={pos.config?.printReceipt ?? true}
        onClose={() => setReceiptOpen(false)}
        onNewOrder={handleNewOrder}
      />

      <TablePicker
        open={tablePickerOpen}
        tables={tables}
        onClose={() => setTablePickerOpen(false)}
        onSelect={(table) => {
          setTableId(table._id);
          setOrderType('dine_in');
          setTablePickerOpen(false);
        }}
      />

      <ShiftDrawer
        open={shiftOpen}
        onClose={() => setShiftOpen(false)}
        shift={openShift}
        live={shiftReport}
        currency={currency}
        processing={processing}
        onOpenShift={doOpenShift}
        onCloseShift={doCloseShift}
      />

      <PreviousOrdersDrawer
        open={previousOpen}
        activeKey={previousActiveKey}
        orders={previousOrders}
        currency={currency}
        onClose={() => setPreviousOpen(false)}
        onChangeTab={(key) => setPreviousActiveKey(key as 'open' | 'history')}
        onView={handleViewOrder}
        onEdit={handleEditPreviousOrder}
        onCancel={handleCancelPreviousOrder}
        onResume={resumeOrder}
      />

      <OrderDetailModal
        open={viewOpen}
        order={viewOrder}
        currency={currency}
        onClose={() => setViewOpen(false)}
        onEdit={handleEditPreviousOrder}
        onCancel={handleCancelPreviousOrder}
      />

      <Drawer
        title="Current order"
        placement="right"
        open={tabletCartOpen}
        onClose={() => setTabletCartOpen(false)}
        width={420}
        styles={{ body: { padding: 0 } }}
      >
        <div style={{ height: 'calc(100vh - 110px)' }}>
          <CartPanel {...cartProps} />
        </div>
      </Drawer>
    </div>
  );
};

export default POS;
