import { Api, ApiError } from '../api';
import { fetchAllPages, type PaginatedResponse } from '@/lib/api/pagination';
import type {
  CashierOperator,
  CashierSession,
  CashierStockSnapshot,
  CloseCashierSessionDto,
  OpenCashierSessionDto,
} from './cashier-sessions-types';

type PosSessionItemResponse = {
  itemId: string;
  openingQty: number;
  soldQty: number;
  actualQty?: number | null;
  closingQty?: number | null;
  item: {
    id: string;
    name: string;
    description: string;
    uom: string;
    sellingPrice: number;
    type: string;
    isMaintainStock: boolean;
    bin: {
      actualQty: number;
      reservedQty: number;
      uom: string;
    } | null;
  };
};

type PosSessionOperatorResponse =
  | string
  | {
      id?: string | number;
      userId?: string | number;
      sub?: string | number;
      username?: string;
      user?: {
        id?: string | number;
        username?: string;
      } | null;
    };

export type PosSessionResponse = {
  id: string;
  storeId: string;
  store: {
    name: string;
    imageUrl: string | null;
    address: string | null;
    phone: string | null;
  };
  status: string;
  createdAt: string;
  updatedAt: string;
  createdBy: PosSessionOperatorResponse;
  openingCash?: number;
  actualCash?: number | null;
  remarks?: string | null;
  closedAt: string | null;
  closedBy: PosSessionOperatorResponse | null;
  items: PosSessionItemResponse[];
};

type PosSessionFilters = {
  createdBy?: string;
  status?: 'active' | 'closed';
  closedBy?: string;
};

function sessionsPath(storeId: string): string {
  return `/api/v1/store/${encodeURIComponent(storeId)}/pos-session`;
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object'
    ? (value as Record<string, unknown>)
    : {};
}

function mapOperator(value: unknown): CashierOperator {
  const raw = asRecord(value);
  const user = asRecord(raw.user);
  const id = raw.id ?? raw.userId ?? raw.sub ?? user.id ?? value;
  const username = raw.username ?? user.username;
  return {
    userId: typeof id === 'string' || typeof id === 'number' ? String(id) : '',
    username:
      typeof username === 'string' && username.trim() ? username : 'Cashier',
  };
}

function mapSnapshot(
  item: PosSessionItemResponse,
  quantity: number,
): CashierStockSnapshot {
  return {
    itemId: String(item.itemId),
    itemName: item.item?.name ?? String(item.itemId),
    uom: item.item?.uom ?? '',
    quantity,
    ...(typeof item.soldQty === 'number' ? { soldQuantity: item.soldQty } : {}),
  };
}

function mapSession(value: PosSessionResponse): CashierSession {
  const items = value.items;
  const openingStock = items.map((item) => mapSnapshot(item, item.openingQty));
  const isClosed = value.status.toLowerCase() === 'closed';
  const closingStock = isClosed
    ? items.flatMap((item) =>
        typeof (item.actualQty ?? item.closingQty) === 'number'
          ? [mapSnapshot(item, item.actualQty ?? item.closingQty ?? 0)]
          : [],
      )
    : undefined;

  return {
    id: value.id,
    storeId: value.storeId,
    status: isClosed ? 'CLOSED' : 'OPEN',
    openedAt: value.createdAt,
    openedBy: mapOperator(value.createdBy),
    ...(typeof value.openingCash === 'number'
      ? { openingCash: value.openingCash }
      : {}),
    openingStock,
    ...(value.closedAt ? { closedAt: value.closedAt } : {}),
    ...(value.closedBy ? { closer: mapOperator(value.closedBy) } : {}),
    ...(typeof value.actualCash === 'number'
      ? { actualCash: value.actualCash }
      : {}),
    ...(value.remarks ? { remarks: value.remarks } : {}),
    ...(closingStock ? { closingStock } : {}),
  };
}

export const cashierSessionsApi = {
  currentSession: async (storeId: string) => {
    try {
      const response = await Api.get<PosSessionResponse | null>(
        `${sessionsPath(storeId)}/current-session`,
      );
      return response.data ? mapSession(response.data) : null;
    } catch (error) {
      if (error instanceof ApiError && error.statusCode === 404) return null;
      throw error;
    }
  },
  listPage: async (
    storeId: string,
    page: number,
    limit: number,
    filters: PosSessionFilters = {},
  ) => {
    const response = await Api.get<PaginatedResponse<PosSessionResponse>>(
      sessionsPath(storeId),
      { params: { ...filters, page, limit } },
    );
    return {
      count: response.data.count,
      rows: response.data.rows.map(mapSession),
    };
  },
  list: async (storeId: string, filters: PosSessionFilters = {}) => {
    const response = await fetchAllPages((page, limit) =>
      Api.get<PaginatedResponse<PosSessionResponse>>(sessionsPath(storeId), {
        params: { ...filters, page, limit },
      }).then((result) => result.data),
    );
    return response.rows.map(mapSession);
  },
  open: (
    storeId: string,
    openingCash: number,
    openingStock: CashierStockSnapshot[],
  ) => {
    const body: OpenCashierSessionDto = {
      openingCash,
      ...(openingStock.length
        ? {
            items: openingStock.map(({ itemId, quantity }) => ({
              itemId,
              openingQty: quantity,
            })),
          }
        : {}),
    };

    return Api.post<void>(sessionsPath(storeId), body).then(
      (response) => response.data,
    );
  },
  close: (storeId: string, closingData: CloseCashierSessionDto) =>
    Api.delete<void>(sessionsPath(storeId), { data: closingData }).then(
      (response) => response.data,
    ),
};
