import { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Eye,
  LogIn,
  LogOut,
  Plus,
  Search,
  Trash2,
  WandSparkles,
} from 'lucide-react';
import { toast } from 'sonner';
import { AppButton } from '@/components/ui/app-button';
import { AppDialog } from '@/components/ui/app-dialog';
import { AppSelect } from '@/components/ui/app-select';
import { PageHeader } from '@/components/ui/page-header';
import { SectionCard } from '@/components/ui/section-card';
import { Separator } from '@/components/ui/separator';
import { useMeQuery } from '@/lib/auth/auth-store';
import { useAvailableCashierSessionItemQuery } from '@/lib/product/product-store';
import {
  useCashierCurrentSessionQuery,
  useCashierSessionsPageQuery,
  useCloseCashierSessionMutation,
  useOpenCashierSessionMutation,
} from '@/lib/cashier-sessions/cashier-sessions-store';
import type {
  CashierSession,
  CashierStockSnapshot,
  CloseCashierSessionDto,
} from '@/lib/cashier-sessions/cashier-sessions-types';
import { CashierSessionDetailDrawer } from './cashier-session-detail-drawer';
import { DataTable } from '@/components/ui/data-table';
import {
  getCoreRowModel,
  useReactTable,
  type ColumnDef,
  type PaginationState,
} from '@tanstack/react-table';
import { TablePagination } from '@/components/ui/table-pagination';
import { formatRp } from '@/lib/transaction-utils';
import { useGetCurrentStoreQuery } from '@/lib/stores/store-store';
import { useTransactionsQuery } from '@/lib/transaction/transaction-store';

type OpeningStockRow = {
  id: number;
  itemId: string;
  quantity: string;
};

type AdvancedStatusFilter = 'all' | 'opened' | 'active' | 'closed';

type DatePreset = 'all' | 'today' | 'week' | 'month' | 'custom';

const DEFAULT_OPENING_CASH = 150_000;
const OPENING_CASH_PRESETS = [100_000, 150_000, 300_000, 500_000] as const;

function formatDate(value?: string): string {
  if (!value) return '—';
  return new Intl.DateTimeFormat('id-ID', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(value));
}

function formatDateOnly(value?: string): string {
  if (!value) return '—';
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(new Date(value));
}

function formatTimeOnly(value?: string): string {
  if (!value) return '—';
  return new Intl.DateTimeFormat('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(value));
}

function formatSessionDuration(startAt: string, now: number): string {
  const start = new Date(startAt).getTime();
  if (!Number.isFinite(start) || now < start) return '—';

  const totalMinutes = Math.floor((now - start) / 60000);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;

  return hours > 0 ? `${hours}j ${minutes}m` : `${minutes}m`;
}

export default function CashierSessionsPage() {
  const { data: user } = useMeQuery();
  const storeId = user?.store?.storeId;
  const isStoreAdmin = user?.store?.role === 'admin';
  const currentStoreQuery = useGetCurrentStoreQuery();
  const [sessionSearch, setSessionSearch] = useState('');
  const [sessionStatusFilter, setSessionStatusFilter] =
    useState<AdvancedStatusFilter>('all');
  const [createdByFilter, setCreatedByFilter] = useState('');
  const [closedByFilter, setClosedByFilter] = useState('');
  const [remarksFilter, setRemarksFilter] = useState('');
  const [openingCashFilter, setOpeningCashFilter] = useState('');
  const [actualCashFilter, setActualCashFilter] = useState('');
  const [datePreset, setDatePreset] = useState<DatePreset>('all');
  const [customDateRange, setCustomDateRange] = useState({
    from: '',
    to: '',
  });
  const [sessionPagination, setSessionPagination] = useState<PaginationState>({
    pageIndex: 0,
    pageSize: 10,
  });
  const normalizedSessionSearch = sessionSearch.trim().toLowerCase();
  const isSearchingSessions = Boolean(normalizedSessionSearch);
  const availableCashierSessionItem = useAvailableCashierSessionItemQuery();
  const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const sessionFilters = useMemo(() => {
    const dateFilters =
      datePreset === 'today'
        ? { dateRange: 'today' as const, timezone }
        : datePreset === 'month'
          ? { dateRange: 'last30days' as const, timezone }
          : datePreset === 'week'
            ? {
                dateRange: 'custom' as const,
                timezone,
                startDate: '',
                endDate: '',
              }
            : datePreset === 'custom' &&
                customDateRange.from &&
                customDateRange.to
              ? {
                  dateRange: 'custom' as const,
                  timezone,
                  startDate: customDateRange.from,
                  endDate: customDateRange.to,
                }
              : {};

    if (datePreset === 'week') {
      const start = new Date();
      start.setDate(start.getDate() - 6);
      return {
        ...(sessionStatusFilter === 'all'
          ? {}
          : { status: sessionStatusFilter }),
        ...(createdByFilter.trim()
          ? { createdBy: createdByFilter.trim() }
          : {}),
        ...(closedByFilter.trim() ? { closedBy: closedByFilter.trim() } : {}),
        dateRange: 'custom' as const,
        timezone,
        startDate: start.toISOString().slice(0, 10),
        endDate: new Date().toISOString().slice(0, 10),
      };
    }

    return {
      ...(sessionStatusFilter === 'all' ? {} : { status: sessionStatusFilter }),
      ...(createdByFilter.trim() ? { createdBy: createdByFilter.trim() } : {}),
      ...(closedByFilter.trim() ? { closedBy: closedByFilter.trim() } : {}),
      ...dateFilters,
    };
  }, [
    actualCashFilter,
    closedByFilter,
    createdByFilter,
    customDateRange,
    datePreset,
    openingCashFilter,
    sessionStatusFilter,
    timezone,
  ]);
  useEffect(() => {
    setSessionPagination((current) => ({ ...current, pageIndex: 0 }));
  }, [sessionFilters]);
  const sessionsQuery = useCashierSessionsPageQuery(
    storeId,
    sessionPagination.pageIndex + 1,
    sessionPagination.pageSize,
    sessionFilters,
    { enabled: isStoreAdmin },
  );
  const latestClosedSessionQuery = useCashierSessionsPageQuery(
    storeId,
    1,
    1,
    { status: 'closed' },
    { enabled: isStoreAdmin },
  );
  const activeSessionQuery = useCashierCurrentSessionQuery(storeId);
  const openMutation = useOpenCashierSessionMutation(storeId);
  const closeMutation = useCloseCashierSessionMutation(storeId);
  const lastClosedSession =
    latestClosedSessionQuery.data?.rows.reduce<CashierSession | null>(
      (latest, session) => {
        if (
          !latest ||
          Date.parse(session.closedAt ?? session.openedAt) >
            Date.parse(latest.closedAt ?? latest.openedAt)
        ) {
          return session;
        }
        return latest;
      },
      null,
    ) ?? null;
  const matchingSessions = useMemo(() => {
    return (sessionsQuery.data?.rows ?? []).filter((session) => {
      if (!normalizedSessionSearch) return true;

      const searchableText = [
        session.id,
        session.openedBy,
        session.closer?.username,
        session.remarks,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();

      return searchableText.includes(normalizedSessionSearch);
    });
  }, [sessionsQuery.data?.rows, normalizedSessionSearch]);
  const totalSessions = sessionsQuery.data?.count ?? 0;
  const sessions = matchingSessions;
  const sessionListIsLoading = sessionsQuery.isLoading;
  const sessionListIsError = sessionsQuery.isError;
  const sessionListHasData = sessionsQuery.data !== undefined;
  const advancedFilterCount =
    (sessionStatusFilter !== 'all' ? 1 : 0) + (datePreset !== 'all' ? 1 : 0);
  const hasSessionFilters = isSearchingSessions || advancedFilterCount > 0;
  const activeSession = activeSessionQuery.data ?? undefined;
  const transactionsQuery = useTransactionsQuery(
    { posSessionId: activeSession?.id },
    { enabled: Boolean(activeSession?.id) },
  );
  const lastSessionTransactionsQuery = useTransactionsQuery(
    { posSessionId: lastClosedSession?.id },
    {
      enabled: Boolean(
        isStoreAdmin &&
        !activeSessionQuery.isLoading &&
        !activeSessionQuery.isError &&
        !activeSession &&
        lastClosedSession?.id,
      ),
    },
  );
  const lastSessionCashDifference = useMemo(() => {
    if (
      lastClosedSession?.actualCash === undefined ||
      lastSessionTransactionsQuery.isLoading ||
      lastSessionTransactionsQuery.isError
    ) {
      return undefined;
    }

    const cashSales = (lastSessionTransactionsQuery.data ?? []).reduce(
      (total, transaction) =>
        transaction.status === 'complete' &&
        transaction.paymentMethod === 'cash'
          ? total + transaction.total
          : total,
      0,
    );

    return Number(
      (
        lastClosedSession.actualCash -
        ((lastClosedSession.openingCash ?? 0) + cashSales)
      ).toFixed(2),
    );
  }, [
    lastClosedSession,
    lastSessionTransactionsQuery.data,
    lastSessionTransactionsQuery.isError,
    lastSessionTransactionsQuery.isLoading,
  ]);
  const lastSessionLabel = !isStoreAdmin
    ? 'Tidak tersedia'
    : latestClosedSessionQuery.isLoading
      ? 'Memuat…'
      : latestClosedSessionQuery.isError
        ? 'Tidak tersedia'
        : lastClosedSession
          ? formatDate(lastClosedSession.closedAt ?? lastClosedSession.openedAt)
          : 'Belum ada sesi';
  const lastSessionDifferenceLabel = !isStoreAdmin
    ? 'Tidak tersedia'
    : lastSessionCashDifference === undefined
      ? lastClosedSession && lastSessionTransactionsQuery.isLoading
        ? 'Memuat…'
        : 'Tidak tersedia'
      : `${lastSessionCashDifference > 0 ? '+' : ''}${formatRp(lastSessionCashDifference)}`;
  const [currentTime, setCurrentTime] = useState(() => Date.now());
  const salesSummary = useMemo(
    () =>
      (transactionsQuery.data ?? []).reduce(
        (summary, transaction) => {
          if (transaction.status === 'complete') {
            summary.total += transaction.total;
            summary[transaction.paymentMethod] += transaction.total;
          }
          return summary;
        },
        { total: 0, cash: 0, qris: 0 },
      ),
    [transactionsQuery.data],
  );
  const salesAvailable =
    !transactionsQuery.isLoading && !transactionsQuery.isError;
  const estimatedCash =
    activeSession?.openingCash === undefined || !salesAvailable
      ? undefined
      : activeSession.openingCash + salesSummary.cash;

  const [openingDialogOpen, setOpeningDialogOpen] = useState(false);
  const [documentSession, setDocumentSession] = useState<CashierSession | null>(
    null,
  );
  const [documentDrawerOpen, setDocumentDrawerOpen] = useState(false);
  const [closingDialogOpen, setClosingDialogOpen] = useState(false);
  const [openingCash, setOpeningCash] = useState(String(DEFAULT_OPENING_CASH));
  const [openingStockRows, setOpeningStockRows] = useState<OpeningStockRow[]>(
    [],
  );
  const openingRowId = useRef(0);
  useEffect(() => {
    if (!activeSession?.id) return;

    const intervalId = window.setInterval(
      () => setCurrentTime(Date.now()),
      60_000,
    );
    return () => window.clearInterval(intervalId);
  }, [activeSession?.id]);
  useEffect(() => {
    if (!sessionListHasData) return;
    const lastPageIndex = Math.max(
      0,
      Math.ceil(totalSessions / sessionPagination.pageSize) - 1,
    );

    if (sessionPagination.pageIndex > lastPageIndex) {
      setSessionPagination((current) => ({
        ...current,
        pageIndex: lastPageIndex,
      }));
    }
  }, [
    sessionListHasData,
    sessionPagination.pageIndex,
    sessionPagination.pageSize,
    totalSessions,
  ]);
  const resetSessionFilters = () => {
    setSessionSearch('');
    setSessionStatusFilter('all');
    setCreatedByFilter('');
    setClosedByFilter('');
    setRemarksFilter('');
    setOpeningCashFilter('');
    setActualCashFilter('');
    setDatePreset('all');
    setCustomDateRange({ from: '', to: '' });
    setSessionPagination((current) => ({ ...current, pageIndex: 0 }));
  };
  const sessionColumns = useMemo<ColumnDef<CashierSession>[]>(
    () => [
      {
        accessorFn: (session) => session.openedAt,
        id: 'openedAt',
        header: 'Dibuka',
        cell: ({ row }) => (
          <div className="min-w-32">
            <p className="font-bold text-primary">
              {formatDateOnly(row.original.openedAt)}
            </p>
            <p className="mt-0.5 whitespace-nowrap text-xs text-(--muted)">
              {formatTimeOnly(row.original.openedAt)} · {row.original.openedBy}
            </p>
          </div>
        ),
      },
      {
        accessorFn: (session) => session.closedAt ?? '',
        id: 'closedAt',
        header: 'Ditutup',
        cell: ({ row }) =>
          row.original.closedAt ? (
            <div className="min-w-32">
              <p className="text-sm font-medium text-primary">
                {formatDateOnly(row.original.closedAt)}
              </p>
              <p className="mt-0.5 whitespace-nowrap text-xs text-(--muted)">
                {formatTimeOnly(row.original.closedAt)}
                {row.original.closer?.username
                  ? ` · ${row.original.closer.username}`
                  : ''}
              </p>
            </div>
          ) : (
            <span className="text-sm text-(--muted)">—</span>
          ),
      },
      {
        accessorFn: (session) => session.openingCash ?? 0,
        id: 'openingCash',
        header: 'Modal awal',
        cell: ({ row }) =>
          row.original.openingCash === undefined
            ? '—'
            : formatRp(row.original.openingCash),
      },
      {
        accessorFn: (session) => session.actualCash ?? 0,
        id: 'actualCash',
        header: 'Modal dihitung',
        cell: ({ row }) =>
          row.original.actualCash === undefined
            ? '—'
            : formatRp(row.original.actualCash),
      },
      {
        accessorKey: 'status',
        header: 'Status',
        cell: ({ row }) => (
          <span
            className={`rounded-full px-2.5 py-1 text-xs font-semibold ${row.original.status === 'OPEN' ? 'bg-[var(--status-success)]/10 text-[var(--status-success)]' : 'bg-[var(--surface-muted)] text-(--muted)'}`}
          >
            {row.original.status}
          </span>
        ),
      },
    ],
    [],
  );
  const sessionsTable = useReactTable({
    data: sessions,
    columns: sessionColumns,
    getCoreRowModel: getCoreRowModel(),
  });
  const openSessionDetails = (session: CashierSession) => {
    setDocumentSession(session);
    setDocumentDrawerOpen(true);
  };
  const mobileSessionColumns = useMemo<ColumnDef<CashierSession>[]>(
    () => [
      {
        accessorKey: 'openedAt',
        header: 'Session',
        cell: ({ row }) => (
          <div className="min-w-0">
            <p className="truncate font-bold">
              {formatDateOnly(row.original.openedAt)}
            </p>
            <p className="text-[11px] text-(--muted)">
              {formatTimeOnly(row.original.openedAt)} · {row.original.openedBy}
            </p>
            <p className="mt-1 text-[11px] tabular-nums text-(--muted)">
              Start{' '}
              {row.original.openingCash === undefined
                ? '—'
                : formatRp(row.original.openingCash)}
              {row.original.actualCash === undefined
                ? ''
                : ` · Counted ${formatRp(row.original.actualCash)}`}
            </p>
          </div>
        ),
      },
      {
        accessorKey: 'status',
        header: 'Status',
        cell: ({ row }) => (
          <span
            className={`rounded-full px-2 py-1 text-[11px] font-semibold ${row.original.status === 'OPEN' ? 'bg-[var(--status-success)]/10 text-[var(--status-success)]' : 'bg-[var(--surface-muted)] text-(--muted)'}`}
          >
            {row.original.status}
          </span>
        ),
      },
    ],
    [],
  );
  const mobileSessionsTable = useReactTable({
    data: sessions,
    columns: mobileSessionColumns,
    getCoreRowModel: getCoreRowModel(),
    getRowId: (session) => session.id,
  });
  const availableItems = (availableCashierSessionItem.data ?? []).filter(
    (item) => item.type !== 'item_bundle' && item.isMaintainStock,
  );

  const selectableItems = availableItems.filter(
    (item) => !openingStockRows.some((line) => line.itemId === item.id),
  );
  const openingItemOptions = (currentRowId: number) =>
    availableItems
      .filter(
        (item) =>
          !openingStockRows.some(
            (line) => line.itemId === item.id && line.id !== currentRowId,
          ),
      )
      .map((item) => ({
        value: item.id,
        label: `${item.name} (Stok gudang: ${item.bin?.actualQty ?? 0} ${item.bin?.uom ?? item.uom})`,
      }));
  const addOpeningRow = () => {
    openingRowId.current += 1;
    setOpeningStockRows((current) => [
      ...current,
      { id: openingRowId.current, itemId: '', quantity: '' },
    ]);
  };
  const fillOpeningItems = () => {
    const selectedItemIds = new Set(
      openingStockRows.map((row) => row.itemId).filter(Boolean),
    );
    const itemsToAdd = availableItems.filter(
      (item) => !selectedItemIds.has(item.id),
    );
    const rowsToAdd = itemsToAdd.map((item) => {
      openingRowId.current += 1;
      return {
        id: openingRowId.current,
        itemId: item.id,
        quantity: String(item.bin?.actualQty ?? 0),
      };
    });

    setOpeningStockRows((current) => {
      const currentItemIds = new Set(
        current.map((row) => row.itemId).filter(Boolean),
      );
      return [
        ...current.filter((row) => row.itemId),
        ...rowsToAdd.filter((row) => !currentItemIds.has(row.itemId)),
      ];
    });
  };
  const selectOpeningItem = (rowId: number, itemId: string) => {
    const item = availableItems.find((candidate) => candidate.id === itemId);
    if (!item) return;

    setOpeningStockRows((current) => {
      if (current.some((line) => line.itemId === itemId && line.id !== rowId)) {
        return current;
      }

      return current.map((line) =>
        line.id === rowId
          ? {
              ...line,
              itemId: item.id,
              quantity: String(item.bin?.actualQty ?? 0),
            }
          : line,
      );
    });
  };

  const handleOpenCashier = async () => {
    if (!storeId || !user) return;
    const openingCashAmount = Number(openingCash);
    if (
      openingCash.trim() === '' ||
      !Number.isFinite(openingCashAmount) ||
      openingCashAmount < 0
    ) {
      toast.error('Enter a valid starting cash amount.');
      return;
    }

    const openingStock: CashierStockSnapshot[] = [];
    for (const row of openingStockRows) {
      if (!row.itemId) continue;
      const item = availableItems.find(
        (candidate) => candidate.id === row.itemId,
      );
      const quantity = Number(row.quantity);
      if (
        !item ||
        row.quantity.trim() === '' ||
        !Number.isFinite(quantity) ||
        quantity < 0
      ) {
        toast.error('Enter a valid physical count for each selected item.');
        return;
      }
      openingStock.push({
        itemId: item.id,
        itemName: item.name,
        uom: item.uom,
        quantity,
      });
    }
    try {
      await openMutation.mutateAsync({
        openingCash: openingCashAmount,
        openingStock,
      });
      setOpeningDialogOpen(false);
      setOpeningCash(String(DEFAULT_OPENING_CASH));
      setOpeningStockRows([]);
      toast.success('Cashier opened', {
        description: 'POS session opened with the recorded starting cash.',
      });
    } catch (error) {
      toast.error('Unable to open cashier', {
        description:
          error instanceof Error ? error.message : 'Please try again.',
      });
    }
  };

  const handleCloseCashier = async (values: CloseCashierSessionDto) => {
    if (!activeSession) return;
    try {
      await closeMutation.mutateAsync(values);
      setDocumentDrawerOpen(false);
      setClosingDialogOpen(false);
      if (!documentDrawerOpen) setDocumentSession(null);
      toast.success('Cashier closed', {
        description: 'Cash and stock counts were saved to the session.',
      });
    } catch (error) {
      toast.error('Unable to close cashier', {
        description:
          error instanceof Error ? error.message : 'Please try again.',
      });
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Sales"
        title="Cashier sessions"
        description="Open and close the store's POS session, then review recorded cash and stock counts."
      />

      {activeSession &&
      !activeSessionQuery.isLoading &&
      !activeSessionQuery.isError ? (
        <div className="grid items-stretch gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(18rem,1fr)]">
          <section
            aria-labelledby="active-session-store"
            className="flex min-w-0 flex-col justify-between gap-5 rounded-xl border border-sidebar-border bg-(--card) p-5"
          >
            <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
              <div className="min-w-0">
                <p className="flex items-center gap-2 text-xs font-semibold text-[var(--status-success)]">
                  <CheckCircle2 size={15} aria-hidden="true" />
                  <span>Sesi Kasir Aktif</span>
                  <span aria-hidden="true" className="text-(--muted)">
                    ·
                  </span>
                  <span className="font-mono text-(--muted)">
                    {activeSession.id.slice(0, 8).toUpperCase()}
                  </span>
                </p>
                <h2
                  id="active-session-store"
                  className="mt-2 break-words text-xl font-semibold text-(--heading) sm:text-2xl"
                >
                  {currentStoreQuery.data?.name ??
                    (currentStoreQuery.isLoading
                      ? 'Memuat toko…'
                      : 'Nama toko tidak tersedia')}
                </h2>
                {currentStoreQuery.isError && (
                  <div
                    className="mt-1 flex flex-wrap items-center gap-2 text-xs text-(--status-danger)"
                    role="alert"
                  >
                    <span>Nama toko gagal dimuat.</span>
                    <AppButton
                      variant="secondary"
                      onClick={() => void currentStoreQuery.refetch()}
                    >
                      Coba lagi
                    </AppButton>
                  </div>
                )}
                <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-(--muted) sm:text-sm">
                  <span>Dibuka {formatDate(activeSession.openedAt)}</span>
                  <span aria-hidden="true">·</span>
                  <span>Oleh {activeSession.openedBy}</span>
                  <span aria-hidden="true">·</span>
                  <span>
                    Durasi{' '}
                    {formatSessionDuration(activeSession.openedAt, currentTime)}
                  </span>
                </p>
              </div>
              <div className="flex shrink-0 flex-wrap gap-2">
                <AppButton
                  variant="secondary"
                  onClick={() => {
                    setDocumentSession(activeSession);
                    setDocumentDrawerOpen(true);
                  }}
                >
                  <Eye size={14} aria-hidden="true" />
                  <span className="ml-2">Rincian</span>
                </AppButton>
                <AppButton
                  disabled={closeMutation.isPending}
                  onClick={() => {
                    setDocumentSession(activeSession);
                    setDocumentDrawerOpen(false);
                    setClosingDialogOpen(true);
                  }}
                >
                  <LogOut size={14} aria-hidden="true" />
                  <span className="ml-2">
                    {closeMutation.isPending ? 'Menutup Kasir…' : 'Tutup Kasir'}
                  </span>
                </AppButton>
              </div>
            </div>

            <Separator className="bg-sidebar-border" />

            <dl className="grid grid-cols-2 gap-x-5 gap-y-4 sm:grid-cols-2 xl:grid-cols-4">
              <div className="min-w-0">
                <dt className="text-xs text-(--muted)">Estimasi Kas</dt>
                <dd className="mt-1 text-lg font-semibold tabular-nums text-(--heading)">
                  {estimatedCash === undefined ? '—' : formatRp(estimatedCash)}
                </dd>
              </div>
              <div className="min-w-0">
                <dt className="text-xs text-(--muted)">Modal Awal</dt>
                <dd className="mt-1 text-lg font-semibold tabular-nums text-(--heading)">
                  {activeSession.openingCash === undefined
                    ? '—'
                    : formatRp(activeSession.openingCash)}
                </dd>
              </div>
              <div className="min-w-0">
                <dt className="text-xs text-(--muted)">Penjualan</dt>
                <dd className="mt-1 text-lg font-semibold tabular-nums text-(--heading)">
                  {salesAvailable ? formatRp(salesSummary.total) : '—'}
                </dd>
              </div>
              <div className="min-w-0">
                <dt className="text-xs text-(--muted)">Jumlah item awal</dt>
                <dd className="mt-1 text-lg font-semibold tabular-nums text-(--heading)">
                  {activeSession.openingStock.length} item
                </dd>
              </div>
            </dl>
          </section>

          <section
            aria-labelledby="session-payment-title"
            className="flex min-w-0 flex-col rounded-xl border border-sidebar-border bg-(--card) p-5"
          >
            <h2
              id="session-payment-title"
              className="text-sm font-medium text-(--primary)"
            >
              Komposisi Pembayaran Sesi
            </h2>
            <p className="mt-1 text-2xl font-semibold tabular-nums text-(--heading)">
              {salesAvailable ? formatRp(salesSummary.total) : '—'}
            </p>

            <Separator className="my-4 bg-[var(--border)]" />

            <dl className="flex flex-col gap-3 text-xs sm:text-sm">
              <div className="flex items-center justify-between gap-3">
                <dt className="text-(--muted)">Penjualan Tunai (Cash)</dt>
                <dd className="shrink-0 font-semibold tabular-nums text-(--primary)">
                  {salesAvailable ? formatRp(salesSummary.cash) : '—'}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-(--muted)">QRIS &amp; Transfer</dt>
                <dd className="shrink-0 font-semibold tabular-nums text-(--primary)">
                  {salesAvailable ? formatRp(salesSummary.qris) : '—'}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-(--muted)">Laci = Modal + Tunai</dt>
                <dd className="shrink-0 font-semibold tabular-nums text-(--heading)">
                  {estimatedCash === undefined ? '—' : formatRp(estimatedCash)}
                </dd>
              </div>
            </dl>

            <Separator className="my-4 bg-[var(--border)]" />

            <p className="text-xs leading-relaxed text-(--muted)">
              Stok bin dikelola otomatis dari item selama sesi berjalan dan
              disinkronkan saat penutupan kasir.
            </p>

            {transactionsQuery.isError && (
              <div
                className="mt-4 flex flex-wrap items-center justify-between gap-3 text-xs text-[var(--status-danger)]"
                role="alert"
              >
                <span>
                  Ringkasan penjualan gagal dimuat
                  {transactionsQuery.error instanceof Error
                    ? `: ${transactionsQuery.error.message}`
                    : '.'}
                </span>
                <AppButton
                  variant="secondary"
                  onClick={() => void transactionsQuery.refetch()}
                >
                  Coba lagi
                </AppButton>
              </div>
            )}
          </section>
        </div>
      ) : (
        <section
          aria-labelledby="open-session-title"
          className="overflow-hidden rounded-xl border border-sidebar-border bg-(--card) shadow-sm"
        >
          {activeSessionQuery.isLoading ? (
            <p className="p-5 text-sm text-(--muted)">Memuat sesi kasir…</p>
          ) : activeSessionQuery.isError ? (
            <div className="flex flex-col items-start gap-3 p-5 sm:p-6">
              <p className="text-sm text-[var(--status-danger)]" role="alert">
                Sesi kasir belum dapat dimuat. Periksa koneksi, lalu coba lagi.
              </p>
              <AppButton
                variant="secondary"
                onClick={() => void activeSessionQuery.refetch()}
              >
                Coba lagi
              </AppButton>
            </div>
          ) : (
            <>
              <div className="flex flex-col gap-5 p-5 sm:flex-row sm:items-start sm:justify-between sm:p-6">
                <div className="min-w-0">
                  <h2
                    id="open-session-title"
                    className="text-xl font-semibold text-(--heading) sm:text-2xl"
                  >
                    Buka sesi kasir untuk memulai shift
                  </h2>
                  <p className="mt-2 max-w-2xl text-sm leading-6 text-(--muted)">
                    Catat modal awal kas laci untuk mulai menerima transaksi di
                    terminal POS. Stok bin dikelola otomatis oleh sistem selama
                    sesi berjalan.
                  </p>
                </div>
                <AppButton
                  onClick={() => setOpeningDialogOpen(true)}
                  disabled={!storeId || openMutation.isPending}
                >
                  <LogIn size={15} aria-hidden="true" />
                  <span className="ml-2">Buka Kasir</span>
                </AppButton>
              </div>
              <Separator className="bg-[var(--border)]" />
              <dl className="grid divide-y divide-[var(--border)] sm:grid-cols-3 sm:divide-x sm:divide-y-0">
                <div className="px-5 py-4 sm:px-6">
                  <dt className="text-xs text-(--muted)">Status Terminal</dt>
                  <dd className="mt-1 text-sm font-semibold text-[var(--status-success)]">
                    Menunggu Pembukaan
                  </dd>
                </div>
                <div className="px-5 py-4 sm:px-6">
                  <dt className="text-xs text-(--muted)">Sesi Terakhir</dt>
                  <dd className="mt-1 text-sm font-medium text-(--primary)">
                    {lastSessionLabel}
                  </dd>
                </div>
                <div className="px-5 py-4 sm:px-6">
                  <dt className="text-xs text-(--muted)">Selisih Terakhir</dt>
                  <dd className="mt-1 text-sm font-medium tabular-nums text-(--primary)">
                    {lastSessionDifferenceLabel}
                  </dd>
                </div>
              </dl>
            </>
          )}
        </section>
      )}

      {isStoreAdmin && (
        <SectionCard
          title="Sesi Kasir"
          description={`Rekam jejak pembukaan dan penutupan kas untuk ${currentStoreQuery.data?.name ?? 'toko ini'}.`}
          flush
        >
          <div className="flex flex-col gap-2 px-5 pb-4 sm:flex-row sm:items-center">
            <label className="flex h-10 min-w-0 items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--card)] px-3 text-sm focus-within:border-[var(--accent)] focus-within:ring-2 focus-within:ring-[var(--accent)]/15 sm:flex-1">
              <Search size={16} className="shrink-0 text-(--muted)" />
              <input
                value={sessionSearch}
                onChange={(event) => {
                  setSessionSearch(event.target.value);
                  setSessionPagination((current) => ({
                    ...current,
                    pageIndex: 0,
                  }));
                }}
                placeholder="Cari kasir, atau catatan..."
                aria-label="Cari sesi kasir"
                className="w-full min-w-0 bg-transparent outline-none placeholder:text-(--muted)"
              />
            </label>

            <AppSelect
              value={datePreset}
              onValueChange={(value) => setDatePreset(value as DatePreset)}
              options={[
                { value: 'all', label: 'Semua tanggal' },
                { value: 'today', label: 'Hari ini' },
                { value: 'week', label: '7 hari terakhir' },
                { value: 'month', label: '30 hari terakhir' },
              ]}
              compact
              floating
              aria-label="Filter rentang tanggal sesi"
              className="w-full sm:w-44 [&>button]:h-10 [&>button]:min-h-0 [&>button]:rounded-xl [&>button]:border [&>button]:border-[var(--border)] [&>button]:bg-[var(--card)]"
            />

            <AppSelect
              value={sessionStatusFilter}
              onValueChange={(value) =>
                setSessionStatusFilter(value as AdvancedStatusFilter)
              }
              options={[
                { value: 'all', label: 'Semua status' },
                { value: 'active', label: 'Aktif' },
                { value: 'closed', label: 'Ditutup' },
              ]}
              compact
              floating
              aria-label="Filter status sesi"
              className="w-full sm:w-40 [&>button]:h-10 [&>button]:min-h-0 [&>button]:rounded-xl [&>button]:border [&>button]:border-[var(--border)] [&>button]:bg-[var(--card)]"
            />

            {(advancedFilterCount > 0 || isSearchingSessions) && (
              <button
                type="button"
                onClick={resetSessionFilters}
                className="h-10 shrink-0 rounded-xl border border-[var(--border)] px-3 text-sm font-medium text-[var(--accent-strong)] transition hover:bg-[var(--surface-muted)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
              >
                Reset
              </button>
            )}
          </div>
          {sessionListIsLoading ? (
            <p className="border-t border-sidebar-border px-5 py-8 text-center text-sm text-(--muted)">
              Memuat sesi kasir...
            </p>
          ) : sessionListIsError ? (
            <div
              className="flex flex-col items-center gap-3 border-t border-sidebar-border px-5 py-8 text-center"
              role="alert"
            >
              <p className="text-sm text-[var(--status-danger)]">
                Gagal memuat dokumen sesi kasir.
              </p>
              <AppButton
                variant="secondary"
                onClick={() => void sessionsQuery.refetch()}
              >
                Coba lagi
              </AppButton>
            </div>
          ) : sessions.length === 0 ? (
            <div className="flex flex-col items-center gap-3 border-t border-sidebar-border px-5 py-8 text-center">
              <p className="text-sm text-(--muted)">
                {hasSessionFilters
                  ? isSearchingSessions
                    ? 'Tidak ada sesi yang cocok di halaman ini. Coba halaman lain atau ubah pencarian.'
                    : 'Tidak ada sesi dengan status ini.'
                  : 'Belum ada dokumen sesi kasir.'}
              </p>
              {hasSessionFilters && (
                <AppButton variant="secondary" onClick={resetSessionFilters}>
                  Reset filter
                </AppButton>
              )}
            </div>
          ) : (
            <>
              <div className="border-t border-sidebar-border">
                <DataTable
                  table={sessionsTable}
                  onRowClick={openSessionDetails}
                  rowClassName="hover:bg-[var(--surface-accent)]/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--accent)]"
                  containerClassName="hidden overflow-x-auto md:block"
                  tableClassName="min-w-[1080px]"
                />
                <DataTable
                  table={mobileSessionsTable}
                  onRowClick={openSessionDetails}
                  rowClassName="hover:bg-[var(--surface-accent)]/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--accent)]"
                  containerClassName="overflow-x-auto md:hidden"
                  tableClassName="table-auto"
                />
              </div>
            </>
          )}
          {!sessionListIsLoading &&
            !sessionListIsError &&
            totalSessions > 0 && (
              <>
                <TablePagination
                  table={sessionsTable}
                  className="hidden md:flex"
                  pagination={sessionPagination}
                  totalItems={totalSessions}
                  onPageChange={(pageIndex) =>
                    setSessionPagination((current) => ({
                      ...current,
                      pageIndex,
                    }))
                  }
                  onPageSizeChange={(pageSize) =>
                    setSessionPagination({ pageIndex: 0, pageSize })
                  }
                  itemLabel="session"
                  itemLabelPlural="sessions"
                />
                <TablePagination
                  table={mobileSessionsTable}
                  className="md:hidden"
                  pagination={sessionPagination}
                  totalItems={totalSessions}
                  onPageChange={(pageIndex) =>
                    setSessionPagination((current) => ({
                      ...current,
                      pageIndex,
                    }))
                  }
                  onPageSizeChange={(pageSize) =>
                    setSessionPagination({ pageIndex: 0, pageSize })
                  }
                  itemLabel="session"
                  itemLabelPlural="sessions"
                />
              </>
            )}
        </SectionCard>
      )}

      <AppDialog
        open={openingDialogOpen}
        onClose={() => {
          setOpeningDialogOpen(false);
          setOpeningCash(String(DEFAULT_OPENING_CASH));
          setOpeningStockRows([]);
        }}
        title="Open cashier"
        description="Catat modal awal kas dan, secara opsional, hitung stok awal barang."
        size="lg"
      >
        <div className="space-y-2.5 pb-2">
          <label className="block text-sm font-medium text-(--primary)">
            Modal awal
            <span className="mt-1.5 flex h-12 items-center overflow-hidden rounded-xl border border-sidebar-border bg-(--card) transition focus-within:border-[var(--accent)] focus-within:ring-2 focus-within:ring-[var(--accent)]/20">
              <span className="pl-3 text-sm text-(--muted)">Rp</span>
              <input
                type="number"
                min="0"
                step="1"
                inputMode="numeric"
                value={openingCash}
                onChange={(event) => setOpeningCash(event.target.value)}
                className="h-full min-w-0 flex-1 bg-transparent px-3 text-right text-base font-semibold tabular-nums text-(--primary) outline-none"
                aria-label="Starting cash for the session"
                placeholder="0"
              />
            </span>
          </label>
          <div
            role="group"
            aria-label="Starting cash shortcuts"
            className="flex flex-wrap gap-2"
          >
            {OPENING_CASH_PRESETS.map((amount) => {
              const isSelected =
                openingCash !== '' && Number(openingCash) === amount;

              return (
                <button
                  key={amount}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => setOpeningCash(String(amount))}
                  className={`min-h-8 rounded-md border px-3 py-1 text-xs font-medium tabular-nums transition hover:border-[var(--accent)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]/30 focus-visible:ring-offset-1 ${
                    isSelected
                      ? 'border-[var(--accent)] bg-[var(--accent)]/10 text-[var(--accent)]'
                      : 'border-sidebar-border bg-(--card) text-(--muted)'
                  }`}
                >
                  {formatRp(amount)}
                </button>
              );
            })}
          </div>
          <section
            aria-labelledby="starting-items-heading"
            className="space-y-2"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h3
                  id="starting-items-heading"
                  className="text-sm font-semibold text-(--primary)"
                >
                  Item awal (tidak wajib)
                </h3>
                <p className="mt-0.5 text-xs text-(--muted)">
                  Pilih item yang ingin diaudit saat tutup kasir.
                </p>
              </div>
              <button
                type="button"
                onClick={fillOpeningItems}
                disabled={
                  availableCashierSessionItem.isLoading ||
                  availableCashierSessionItem.isError ||
                  selectableItems.length === 0
                }
                className="inline-flex min-h-8 shrink-0 items-center gap-1 rounded-md px-2 text-xs font-semibold text-[var(--accent)] transition hover:bg-[var(--accent)]/8 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]/30 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <WandSparkles size={14} aria-hidden="true" />
                Isi cepat
              </button>
            </div>

            {availableCashierSessionItem.isError && (
              <div
                className="flex items-center justify-between gap-3 text-sm text-[var(--status-danger)]"
                role="alert"
              >
                <span>
                  Opening items could not be loaded. You can still open the
                  session with cash only.
                </span>
                <AppButton
                  variant="secondary"
                  onClick={() => void availableCashierSessionItem.refetch()}
                >
                  Retry
                </AppButton>
              </div>
            )}

            {openingStockRows.length > 0 ? (
              <div className="overflow-hidden rounded-xl border border-sidebar-border divide-y divide-[var(--border)]">
                {openingStockRows.map((row) => {
                  const item = availableItems.find(
                    (candidate) => candidate.id === row.itemId,
                  );
                  const binQuantity = item?.bin?.actualQty ?? 0;
                  const reservedQuantity = item?.bin?.reservedQty ?? 0;
                  const availableQuantity = Math.max(
                    0,
                    binQuantity - reservedQuantity,
                  );
                  const unit = item?.bin?.uom ?? item?.uom ?? '';

                  return (
                    <div key={row.id} className="p-2">
                      <div className="grid grid-cols-[minmax(0,1fr)_4.25rem_2rem] items-center gap-1.5">
                        <div className="min-w-0 rounded-lg border border-sidebar-border">
                          <AppSelect
                            value={row.itemId}
                            onValueChange={(itemId) =>
                              selectOpeningItem(row.id, itemId)
                            }
                            options={openingItemOptions(row.id)}
                            floating
                            compact
                            placeholder={
                              availableCashierSessionItem.isLoading
                                ? 'Loading items...'
                                : 'Choose item / bin...'
                            }
                            disabled={availableCashierSessionItem.isLoading}
                            aria-label={`Select item for row ${row.id}`}
                          />
                        </div>
                        <input
                          type="number"
                          min="0"
                          step="any"
                          inputMode="decimal"
                          value={row.quantity}
                          onChange={(event) =>
                            setOpeningStockRows((current) =>
                              current.map((currentRow) =>
                                currentRow.id === row.id
                                  ? {
                                      ...currentRow,
                                      quantity: event.target.value,
                                    }
                                  : currentRow,
                              ),
                            )
                          }
                          disabled={!row.itemId}
                          className="h-11 w-full min-w-0 rounded-lg border border-sidebar-border bg-(--card) px-1 text-center text-sm tabular-nums text-(--primary) outline-none focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent)]/20 disabled:cursor-not-allowed disabled:opacity-50"
                          aria-label={
                            item
                              ? `Physical count for ${item.name}`
                              : `Physical count for row ${row.id}`
                          }
                        />
                        <button
                          type="button"
                          aria-label={`Remove ${item?.name ?? `row ${row.id}`}`}
                          onClick={() =>
                            setOpeningStockRows((current) =>
                              current.filter(
                                (currentRow) => currentRow.id !== row.id,
                              ),
                            )
                          }
                          className="inline-flex h-9 w-8 items-center justify-center rounded-md text-(--muted) transition hover:bg-[var(--status-danger)]/10 hover:text-[var(--status-danger)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]/30"
                        >
                          <Trash2 size={15} aria-hidden="true" />
                        </button>
                      </div>
                      {item && (
                        <dl className="mt-1 flex flex-wrap gap-x-3 px-1 text-[10px] leading-4 text-(--muted) tabular-nums">
                          <div className="flex gap-1">
                            <dt>Total Stok:</dt>
                            <dd>
                              {binQuantity} {unit}
                            </dd>
                          </div>
                          <div className="flex gap-1">
                            <dt>Stok Dipesan:</dt>
                            <dd>
                              {reservedQuantity} {unit}
                            </dd>
                          </div>
                          <div className="flex gap-1 font-medium text-(--accent)">
                            <dt>Stok Aktual:</dt>
                            <dd>
                              {availableQuantity} {unit}
                            </dd>
                          </div>
                        </dl>
                      )}
                    </div>
                  );
                })}
              </div>
            ) : availableCashierSessionItem.isError ? null : (
              <p className="py-2 text-center text-xs text-(--muted)">
                {availableCashierSessionItem.isLoading
                  ? 'Loading stock items...'
                  : availableItems.length === 0
                    ? 'No stock-managed items available to count.'
                    : 'No items added. Add a row or use quick fill.'}
              </p>
            )}

            <button
              type="button"
              onClick={addOpeningRow}
              disabled={
                availableCashierSessionItem.isLoading ||
                availableCashierSessionItem.isError ||
                selectableItems.length === 0
              }
              className="flex min-h-9 w-full items-center justify-center gap-1.5 rounded-lg border border-sidebar-border bg-(--card) px-3 py-1.5 text-xs font-medium text-(--primary) transition hover:border-[var(--accent)] hover:text-[var(--accent)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]/30 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Plus size={14} aria-hidden="true" />
              Tambah baris item
            </button>
            <p className="text-xs text-(--muted)">
              {openingStockRows.filter((row) => row.itemId).length} item pembuka
            </p>
          </section>

          <div className="sticky bottom-0 z-10 -mx-5 -mb-4 space-y-3 border-t border-sidebar-border bg-(--card) px-5 pb-4 pt-3">
            <p className="text-xs text-(--muted)">
              Kasir: {user?.username ?? '—'}
            </p>
            <div className="flex justify-end gap-2">
              <AppButton
                variant="secondary"
                onClick={() => {
                  setOpeningDialogOpen(false);
                  setOpeningCash(String(DEFAULT_OPENING_CASH));
                  setOpeningStockRows([]);
                }}
              >
                Batal
              </AppButton>
              <AppButton
                onClick={() => void handleOpenCashier()}
                disabled={openMutation.isPending}
              >
                <LogIn size={15} />
                <span className="ml-2">
                  {openMutation.isPending ? 'Membuka...' : 'Buat sesi kasir'}
                </span>
              </AppButton>
            </div>
          </div>
        </div>
      </AppDialog>

      {documentSession && (
        <CashierSessionDetailDrawer
          session={documentSession}
          open={documentDrawerOpen}
          onOpenChange={setDocumentDrawerOpen}
          onCloseAnimationEnd={() => {
            if (!documentDrawerOpen) setDocumentSession(null);
          }}
          openClosingDialog={closingDialogOpen}
          onClosingDialogOpenChange={setClosingDialogOpen}
          canClose={Boolean(
            documentSession.id === activeSession?.id &&
            documentSession.status === 'OPEN',
          )}
          isClosing={closeMutation.isPending}
          onCloseSession={(values) => void handleCloseCashier(values)}
        />
      )}
    </div>
  );
}
