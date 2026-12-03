import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { cashierSessionsApi } from './cashier-sessions-api';
import type {
  CashierStockSnapshot,
  CloseCashierSessionDto,
} from './cashier-sessions-types';

export const cashierSessionQueryKeys = {
  all: ['cashier-sessions'] as const,
  list: (storeId?: string) =>
    [...cashierSessionQueryKeys.all, storeId] as const,
  current: (storeId?: string) =>
    [...cashierSessionQueryKeys.list(storeId), 'current'] as const,
  page: (
    storeId: string | undefined,
    page: number,
    limit: number,
    filters: { status?: 'active' | 'closed' } = {},
  ) =>
    [
      ...cashierSessionQueryKeys.list(storeId),
      'page',
      page,
      limit,
      filters,
    ] as const,
};

type CashierSessionQueryOptions = {
  enabled?: boolean;
};

export function useCashierSessionsQuery(
  storeId?: string,
  options: CashierSessionQueryOptions = {},
) {
  return useQuery({
    queryKey: cashierSessionQueryKeys.list(storeId),
    queryFn: () => cashierSessionsApi.list(storeId!),
    enabled: Boolean(storeId) && (options.enabled ?? true),
    refetchOnWindowFocus: true,
  });
}

export function useCashierCurrentSessionQuery(storeId?: string) {
  return useQuery({
    queryKey: cashierSessionQueryKeys.current(storeId),
    queryFn: () => cashierSessionsApi.currentSession(storeId!),
    enabled: Boolean(storeId),
    refetchOnWindowFocus: false,
  });
}

export function useCashierSessionsPageQuery(
  storeId: string | undefined,
  page: number,
  limit: number,
  filters: { status?: 'active' | 'closed' } = {},
  options: CashierSessionQueryOptions = {},
) {
  return useQuery({
    queryKey: cashierSessionQueryKeys.page(storeId, page, limit, filters),
    queryFn: () => cashierSessionsApi.listPage(storeId!, page, limit, filters),
    enabled: Boolean(storeId) && (options.enabled ?? true),
    refetchOnWindowFocus: true,
  });
}

export function useOpenCashierSessionMutation(storeId?: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: {
      openingCash: number;
      openingStock: CashierStockSnapshot[];
    }) => {
      if (!storeId) throw new Error('Select a store before opening cashier.');
      return cashierSessionsApi.open(
        storeId,
        input.openingCash,
        input.openingStock,
      );
    },
    onSuccess: () =>
      queryClient.invalidateQueries({
        queryKey: cashierSessionQueryKeys.list(storeId),
      }),
  });
}

export function useCloseCashierSessionMutation(storeId?: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (closingData: CloseCashierSessionDto) => {
      if (!storeId) throw new Error('Select a store before closing cashier.');
      return cashierSessionsApi.close(storeId, closingData);
    },
    onSuccess: () =>
      queryClient.invalidateQueries({
        queryKey: cashierSessionQueryKeys.list(storeId),
      }),
  });
}
