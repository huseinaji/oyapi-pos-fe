import { useQuery } from '@tanstack/react-query';
import {
  createDashboardQuery,
  dashboardApi,
} from '@/lib/dashboard/dashboard-api';
import type { PeriodFilter } from '@/lib/dashboard-utils';

export const dashboardQueryKeys = {
  summary: (
    storeId: string | undefined,
    query: ReturnType<typeof createDashboardQuery>,
  ) => ['dashboard', 'summary', storeId, query] as const,
};

export function useDashboardSummaryQuery(
  storeId: string | undefined,
  period: PeriodFilter,
  customFrom?: string,
  customTo?: string,
) {
  const query = createDashboardQuery(period, customFrom, customTo);

  return useQuery({
    queryKey: dashboardQueryKeys.summary(storeId, query),
    queryFn: () => dashboardApi.getSummary(query),
    enabled: Boolean(storeId),
    refetchOnWindowFocus: true,
  });
}
