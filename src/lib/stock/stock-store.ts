import { useQuery } from '@tanstack/react-query';
import { stockApi } from './stock-api';
import { useMeQuery } from '@/lib/auth/auth-store';
import type { StockLedgerFilters } from './stock-types';

export const stockQueryKeys = {
  all: ['stock'] as const,
  ledger: (
    storeId: string | undefined,
    page: number,
    limit: number,
    filters: StockLedgerFilters,
  ) =>
    [...stockQueryKeys.all, 'ledger', storeId, page, limit, filters] as const,
  bins: (storeId: string | undefined, itemId?: string) =>
    [...stockQueryKeys.all, 'bins', storeId, itemId] as const,
};

export function useStockLedgerQuery(
  page: number,
  limit: number,
  filters: StockLedgerFilters = {},
) {
  const storeId = useMeQuery().data?.store?.storeId;
  return useQuery({
    queryKey: stockQueryKeys.ledger(storeId, page, limit, filters),
    queryFn: () => stockApi.list(storeId!, page, limit, filters),
    enabled: Boolean(storeId),
  });
}

export function useStockBinsQuery(itemId?: string) {
  const storeId = useMeQuery().data?.store?.storeId;
  return useQuery({
    queryKey: stockQueryKeys.bins(storeId, itemId),
    queryFn: () => stockApi.bins(storeId!, { itemId }),
    enabled: Boolean(storeId),
  });
}
