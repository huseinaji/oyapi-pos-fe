import { Api } from '@/lib/api';
import { getPeriodRange, type PeriodFilter } from '@/lib/dashboard-utils';

export type DashboardSummary = {
  totalRevenue: number;
  totalTransaction: number;
  avgOrderValue: number;
};

export type DashboardQuery = {
  period: 'today' | 'last_7_days' | 'last_30_days' | 'date_range';
  startDateTime: string;
  endDateTime: string;
  timezone: string;
};

export function createDashboardQuery(
  period: PeriodFilter,
  customFrom?: string,
  customTo?: string,
): DashboardQuery {
  const { from, to } = getPeriodRange(period, customFrom, customTo);
  const periodValue: DashboardQuery['period'] =
    period === 'week'
      ? 'last_7_days'
      : period === 'month'
        ? 'last_30_days'
        : period === 'custom'
          ? 'date_range'
          : 'today';

  return {
    period: periodValue,
    startDateTime: from.toISOString(),
    endDateTime: to.toISOString(),
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
  };
}

export const dashboardApi = {
  getSummary: (query: DashboardQuery) =>
    Api.post<DashboardSummary>('/api/v1/dashboard', query).then(
      (response) => response.data,
    ),
};
