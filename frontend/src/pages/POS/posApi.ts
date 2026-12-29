import { request } from '@/request';
import type {
  PosAnalytics,
  PosLoyalty,
  PosMenuResponse,
  PosOrder,
  PosShift,
  PosTable,
  SalePayload,
} from './types';

const OFFLINE_QUEUE_KEY = 'pos_offline_sales_v1';

interface QueuedSale {
  id: string;
  posId: string;
  payload: SalePayload;
  createdAt: string;
}

function readQueue(): QueuedSale[] {
  try {
    const raw = localStorage.getItem(OFFLINE_QUEUE_KEY);
    return raw ? (JSON.parse(raw) as QueuedSale[]) : [];
  } catch {
    return [];
  }
}

function writeQueue(queue: QueuedSale[]) {
  try {
    localStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(queue));
  } catch {
    // Ignore quota / privacy-mode failures.
  }
}

export const posOffline = {
  list(): QueuedSale[] {
    return readQueue();
  },
  count(): number {
    return readQueue().length;
  },
  enqueue(posId: string, payload: SalePayload) {
    const queue = readQueue();
    queue.push({
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      posId,
      payload,
      createdAt: new Date().toISOString(),
    });
    writeQueue(queue);
  },
  async flush(): Promise<{ synced: number; remaining: number }> {
    const queue = readQueue();
    const remaining: QueuedSale[] = [];
    let synced = 0;
    for (const entry of queue) {
      try {
        const response = await request.post({
          entity: `/pos/${entry.posId}/process-sale`,
          jsonData: { ...entry.payload, __offlineSync: true },
        });
        if (response && response.success) {
          synced += 1;
        } else {
          remaining.push(entry);
        }
      } catch {
        remaining.push(entry);
      }
    }
    writeQueue(remaining);
    return { synced, remaining: remaining.length };
  },
};

function unwrap<T>(response: { success?: boolean; result?: unknown; message?: string }): T {
  if (!response || response.success === false) {
    throw new Error(response?.message || 'Request failed');
  }
  return response.result as T;
}

export const posApi = {
  getMenu: async (id: string): Promise<PosMenuResponse> => {
    const response = await request.get({ entity: `/pos/${id}/menu` });
    return unwrap<PosMenuResponse>(response);
  },

  initializeSample: async (id: string, type: string) => {
    const response = await request.post({
      entity: `/pos/${id}/initialize-sample`,
      jsonData: { type },
    });
    return unwrap(response);
  },

  listTables: async (id: string): Promise<PosTable[]> => {
    const response = await request.get({ entity: `/pos/${id}/tables` });
    return unwrap<PosTable[]>(response);
  },

  createTable: async (id: string, data: Partial<PosTable>) => {
    const response = await request.post({ entity: `/pos/${id}/tables`, jsonData: data });
    return unwrap<PosTable>(response);
  },

  updateTable: async (id: string, tableId: string, data: Partial<PosTable>) => {
    const response = await request.patch({
      entity: `/pos/${id}/tables/${tableId}`,
      jsonData: data as Record<string, unknown>,
    });
    return unwrap<PosTable>(response);
  },

  deleteTable: async (id: string, tableId: string) => {
    const response = await request.del({ entity: `/pos/${id}/tables/${tableId}` });
    return response;
  },

  listOrdersQuery: async (
    id: string,
    params: Record<string, string | number | undefined> = {}
  ): Promise<PosOrder[]> => {
    const query = Object.entries(params)
      .filter(([, value]) => value !== undefined && value !== '')
      .map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`)
      .join('&');
    const response = await request.get({ entity: `/pos/${id}/orders${query ? `?${query}` : ''}` });
    return unwrap<PosOrder[]>(response);
  },

  holdOrder: async (id: string, payload: SalePayload): Promise<PosOrder> => {
    const response = await request.post({ entity: `/pos/${id}/orders`, jsonData: payload as unknown as Record<string, unknown> });
    return unwrap<PosOrder>(response);
  },

  createKitchenOrder: async (id: string, payload: SalePayload): Promise<PosOrder> => {
    const response = await request.post({
      entity: `/pos/${id}/orders/kitchen`,
      jsonData: payload as unknown as Record<string, unknown>,
    });
    return unwrap<PosOrder>(response);
  },

  readOrder: async (id: string, orderId: string): Promise<PosOrder> => {
    const response = await request.get({ entity: `/pos/${id}/orders/${orderId}` });
    return unwrap<PosOrder>(response);
  },

  updateOrderStatus: async (id: string, orderId: string, data: Record<string, unknown>): Promise<PosOrder> => {
    const response = await request.patch({ entity: `/pos/${id}/orders/${orderId}/status`, jsonData: data });
    return unwrap<PosOrder>(response);
  },

  updateOrderItemStatus: async (
    id: string,
    orderId: string,
    itemId: string,
    prepStatus: string
  ): Promise<PosOrder> => {
    const response = await request.patch({
      entity: `/pos/${id}/orders/${orderId}/items/${itemId}`,
      jsonData: { prepStatus },
    });
    return unwrap<PosOrder>(response);
  },

  cancelOrder: async (id: string, orderId: string): Promise<PosOrder> => {
    const response = await request.post({ entity: `/pos/${id}/orders/${orderId}/cancel`, jsonData: {} });
    return unwrap<PosOrder>(response);
  },

  processSale: async (id: string, payload: SalePayload): Promise<{
    invoice?: { _id: string; number?: number };
    order?: PosOrder;
    change?: number;
    paidTotal?: number;
    loyalty?: PosLoyalty;
  }> => {
    const response = await request.post({
      entity: `/pos/${id}/process-sale`,
      jsonData: payload as unknown as Record<string, unknown>,
    });
    return unwrap(response);
  },

  getKds: async (id: string, station = 'all'): Promise<PosOrder[]> => {
    const response = await request.get({ entity: `/pos/${id}/kds?station=${station}` });
    return unwrap<PosOrder[]>(response);
  },

  listShifts: async (id: string): Promise<PosShift[]> => {
    const response = await request.get({ entity: `/pos/${id}/shifts` });
    return unwrap<PosShift[]>(response);
  },

  openShift: async (id: string, openingFloat: number, notes = ''): Promise<PosShift> => {
    const response = await request.post({
      entity: `/pos/${id}/shifts/open`,
      jsonData: { openingFloat, notes },
    });
    return unwrap<PosShift>(response);
  },

  closeShift: async (id: string, shiftId: string, closingCash: number, notes = ''): Promise<PosShift> => {
    const response = await request.post({
      entity: `/pos/${id}/shifts/${shiftId}/close`,
      jsonData: { closingCash, notes },
    });
    return unwrap<PosShift>(response);
  },

  getShiftReport: async (id: string): Promise<{ openShift: PosShift | null; live: Record<string, number> }> => {
    const response = await request.get({ entity: `/pos/${id}/shift-report` });
    return unwrap(response);
  },

  lookupCustomer: async (id: string, q: string): Promise<{
    loyalty: PosLoyalty | null;
    client: { _id?: string; name?: string; phone?: string } | null;
    recentOrders: PosOrder[];
  }> => {
    const response = await request.get({ entity: `/pos/${id}/customer-lookup?q=${encodeURIComponent(q)}` });
    return unwrap(response);
  },

  getAnalytics: async (id: string, from?: string, to?: string): Promise<PosAnalytics> => {
    const query = [from ? `from=${from}` : '', to ? `to=${to}` : ''].filter(Boolean).join('&');
    const response = await request.get({ entity: `/pos/${id}/analytics${query ? `?${query}` : ''}` });
    return unwrap<PosAnalytics>(response);
  },
};
