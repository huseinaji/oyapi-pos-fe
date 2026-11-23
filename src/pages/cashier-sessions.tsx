import { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Eye,
  LogIn,
  LogOut,
  Package,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import { toast } from 'sonner';
import { AppButton } from '@/components/ui/app-button';
import { AppDialog } from '@/components/ui/app-dialog';
import { Input } from '@/components/ui/input';
import { AppSelect } from '@/components/ui/app-select';
import { PageHeader } from '@/components/ui/page-header';
import { SectionCard } from '@/components/ui/section-card';
import { Separator } from '@/components/ui/separator';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { useMeQuery } from '@/lib/auth/auth-store';
import { useProductsQuery } from '@/lib/product/product-store';
import {
  useCashierCurrentSessionQuery,
  useCashierSessionsQuery,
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
import { ITEM_TYPE_OPTIONS } from '@/lib/product/product-types';
import { TablePagination } from '@/components/ui/table-pagination';
import { formatRp } from '@/lib/transaction-utils';
import { useGetCurrentStoreQuery } from '@/lib/stores/store-store';
import { useTransactionsQuery } from '@/lib/transaction/transaction-store';

type OpeningStockRow = {
  id: number;
  itemId: string;
  quantity: string;
};

type SessionStatusFilter = 'all' | 'active' | 'closed';

const SESSION_STATUS_OPTIONS: {
  value: SessionStatusFilter;
  label: string;
}[] = [
  { value: 'all', label: 'Semua' },
  { value: 'active', label: 'Aktif' },
  { value: 'closed', label: 'Ditutup' },
];

function formatDate(value?: string): string {
  if (!value) return '—';
  return new Intl.DateTimeFormat('id-ID', {
    dateStyle: 'medium',
    timeStyle: 'short',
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
    useState<SessionStatusFilter>('all');
  const [sessionPagination, setSessionPagination] = useState<PaginationState>({
    pageIndex: 0,
    pageSize: 10,
  });
  const normalizedSessionSearch = sessionSearch.trim().toLowerCase();
  const isSearchingSessions = Boolean(normalizedSessionSearch);
  const sessionStatusQuery =
    sessionStatusFilter === 'all' ? {} : { status: sessionStatusFilter };
  const productsQuery = useProductsQuery();
  const sessionsQuery = useCashierSessionsPageQuery(
    storeId,
    sessionPagination.pageIndex + 1,
    sessionPagination.pageSize,
    sessionStatusQuery,
    { enabled: isStoreAdmin },
  );
  const allSessionsQuery = useCashierSessionsQuery(storeId, {
    enabled: isStoreAdmin,
  });
  const activeSessionQuery = useCashierCurrentSessionQuery(storeId);
  const openMutation = useOpenCashierSessionMutation(storeId);
  const closeMutation = useCloseCashierSessionMutation(storeId);
  const matchingSessions = useMemo(() => {
    if (!normalizedSessionSearch) return [];

    return (allSessionsQuery.data ?? []).filter((session) => {
      const matchesStatus =
        sessionStatusFilter === 'all' ||
        (sessionStatusFilter === 'active' && session.status === 'OPEN') ||
        (sessionStatusFilter === 'closed' && session.status === 'CLOSED');
      const searchableText = [
        session.id,
        session.openedBy.username,
        session.closer?.username,
        session.remarks,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();

      return matchesStatus && searchableText.includes(normalizedSessionSearch);
    });
  }, [allSessionsQuery.data, normalizedSessionSearch, sessionStatusFilter]);
  const totalSessions = isSearchingSessions
    ? matchingSessions.length
    : (sessionsQuery.data?.count ?? 0);
  const sessions = useMemo(
    () =>
      isSearchingSessions
        ? matchingSessions.slice(
            sessionPagination.pageIndex * sessionPagination.pageSize,
            (sessionPagination.pageIndex + 1) * sessionPagination.pageSize,
          )
        : (sessionsQuery.data?.rows ?? []),
    [
      isSearchingSessions,
      matchingSessions,
      sessionPagination.pageIndex,
      sessionPagination.pageSize,
      sessionsQuery.data?.rows,
    ],
  );
  const sessionListIsLoading = isSearchingSessions
    ? allSessionsQuery.isLoading
    : sessionsQuery.isLoading;
  const sessionListIsError = isSearchingSessions
    ? allSessionsQuery.isError
    : sessionsQuery.isError;
  const sessionListHasData = isSearchingSessions
    ? allSessionsQuery.data !== undefined
    : sessionsQuery.data !== undefined;
  const hasSessionFilters =
    isSearchingSessions || sessionStatusFilter !== 'all';
  const activeSession = activeSessionQuery.data ?? undefined;
  const transactionsQuery = useTransactionsQuery(
    { posSessionId: activeSession?.id },
    { enabled: Boolean(activeSession?.id) },
  );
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
  console.log(user?.store?.role)
  const canCloseSession = Boolean(
    user?.store?.role === 'admin' || activeSession?.openedBy.userId === user?.sub,
  );
  const [openingDialogOpen, setOpeningDialogOpen] = useState(false);
  const [documentSession, setDocumentSession] = useState<CashierSession | null>(
    null,
  );
  const [documentDrawerOpen, setDocumentDrawerOpen] = useState(false);
  const [closingDialogOpen, setClosingDialogOpen] = useState(false);
  const [openingCash, setOpeningCash] = useState('');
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
    setSessionPagination((current) => ({ ...current, pageIndex: 0 }));
  };
  const sessionColumns = useMemo<ColumnDef<CashierSession>[]>(
    () => [
      {
        accessorFn: (session) => session.openedAt,
        id: 'openedAt',
        header: 'Opened',
        cell: ({ row }) => formatDate(row.original.openedAt),
      },
      {
        accessorFn: (session) => session.openedBy.username,
        id: 'openedBy',
        header: 'Opened by',
        cell: ({ row }) => row.original.openedBy.username,
      },
      {
        accessorFn: (session) => session.openingCash ?? 0,
        id: 'openingCash',
        header: 'Starting cash',
        cell: ({ row }) =>
          row.original.openingCash === undefined
            ? '—'
            : formatRp(row.original.openingCash),
      },
      {
        accessorFn: (session) => session.closedAt ?? '',
        id: 'closedAt',
        header: 'Closed',
        cell: ({ row }) => formatDate(row.original.closedAt ?? undefined),
      },
      {
        accessorFn: (session) => session.closer?.username ?? '',
        id: 'closer',
        header: 'Closed by',
        cell: ({ row }) => row.original.closer?.username ?? '—',
      },
      {
        accessorFn: (session) => session.actualCash ?? 0,
        id: 'actualCash',
        header: 'Cash counted',
        cell: ({ row }) =>
          row.original.actualCash === undefined
            ? '—'
            : formatRp(row.original.actualCash),
      },
      {
        accessorFn: (session) => session.remarks ?? '',
        id: 'remarks',
        header: 'Remarks',
        cell: ({ row }) => (
          <span
            className="block max-w-48 truncate"
            title={row.original.remarks ?? undefined}
          >
            {row.original.remarks?.trim() || '—'}
          </span>
        ),
      },
      {
        accessorKey: 'status',
        header: 'Status',
        cell: ({ row }) => (
          <span
            className={`rounded-full px-2.5 py-1 text-xs font-semibold ${row.original.status === 'OPEN' ? 'bg-[var(--status-success)]/10 text-[var(--status-success)]' : 'bg-[var(--surface-muted)] text-[var(--muted)]'}`}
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
            <p className="truncate font-medium">
              {row.original.openedBy.username}
            </p>
            <p className="text-[11px] text-[var(--muted)]">
              {formatDate(row.original.openedAt)}
            </p>
            <p className="mt-1 text-[11px] tabular-nums text-[var(--muted)]">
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
            className={`rounded-full px-2 py-1 text-[11px] font-semibold ${row.original.status === 'OPEN' ? 'bg-[var(--status-success)]/10 text-[var(--status-success)]' : 'bg-[var(--surface-muted)] text-[var(--muted)]'}`}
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
  // filter tidak muncul untuk item bundle
  const availableItems = (productsQuery.data?.rows ?? []).filter(
    (i) => i.type !== ITEM_TYPE_OPTIONS[2],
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
        label: `${item.name} · bin ${item.bin?.actualQty ?? 0} ${item.uom}`,
      }));
  const addOpeningRow = () => {
    openingRowId.current += 1;
    setOpeningStockRows((current) => [
      ...current,
      { id: openingRowId.current, itemId: '', quantity: '' },
    ]);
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
      setOpeningCash('');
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
            className="flex min-w-0 flex-col justify-between gap-5 rounded-xl border border-[var(--border)] bg-[var(--card)] p-5"
          >
            <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
              <div className="min-w-0">
                <p className="flex items-center gap-2 text-xs font-semibold text-[var(--status-success)]">
                  <CheckCircle2 size={15} aria-hidden="true" />
                  <span>Sesi Kasir Aktif</span>
                  <span aria-hidden="true" className="text-[var(--muted)]">
                    ·
                  </span>
                  <span className="font-mono text-[var(--muted)]">
                    {activeSession.id.slice(0, 8).toUpperCase()}
                  </span>
                </p>
                <h2
                  id="active-session-store"
                  className="mt-2 break-words text-xl font-semibold text-[var(--heading)] sm:text-2xl"
                >
                  {currentStoreQuery.data?.name ??
                    (currentStoreQuery.isLoading
                      ? 'Memuat toko…'
                      : 'Nama toko tidak tersedia')}
                </h2>
                {currentStoreQuery.isError && (
                  <div
                    className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[var(--status-danger)]"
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
                <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[var(--muted)] sm:text-sm">
                  <span>Dibuka {formatDate(activeSession.openedAt)}</span>
                  <span aria-hidden="true">·</span>
                  <span>Oleh {activeSession.openedBy.username}</span>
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
                  disabled={!canCloseSession || closeMutation.isPending}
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

            <Separator className="bg-[var(--border)]" />

            <dl className="grid grid-cols-2 gap-x-5 gap-y-4 sm:grid-cols-2 xl:grid-cols-4">
              <div className="min-w-0">
                <dt className="text-xs text-[var(--muted)]">Estimasi Kas</dt>
                <dd className="mt-1 text-lg font-semibold tabular-nums text-[var(--heading)]">
                  {estimatedCash === undefined ? '—' : formatRp(estimatedCash)}
                </dd>
              </div>
              <div className="min-w-0">
                <dt className="text-xs text-[var(--muted)]">Modal Awal</dt>
                <dd className="mt-1 text-lg font-semibold tabular-nums text-[var(--heading)]">
                  {activeSession.openingCash === undefined
                    ? '—'
                    : formatRp(activeSession.openingCash)}
                </dd>
              </div>
              <div className="min-w-0">
                <dt className="text-xs text-[var(--muted)]">Penjualan</dt>
                <dd className="mt-1 text-lg font-semibold tabular-nums text-[var(--heading)]">
                  {salesAvailable ? formatRp(salesSummary.total) : '—'}
                </dd>
              </div>
              <div className="min-w-0">
                <dt className="text-xs text-[var(--muted)]">Starting Items</dt>
                <dd className="mt-1 text-lg font-semibold tabular-nums text-[var(--heading)]">
                  {activeSession.openingStock.length} item
                </dd>
              </div>
            </dl>
          </section>

          <section
            aria-labelledby="session-payment-title"
            className="flex min-w-0 flex-col rounded-xl border border-[var(--border)] bg-[var(--card)] p-5"
          >
            <h2
              id="session-payment-title"
              className="text-sm font-medium text-[var(--primary)]"
            >
              Komposisi Pembayaran Sesi
            </h2>
            <p className="mt-1 text-2xl font-semibold tabular-nums text-[var(--heading)]">
              {salesAvailable ? formatRp(salesSummary.total) : '—'}
            </p>

            <Separator className="my-4 bg-[var(--border)]" />

            <dl className="flex flex-col gap-3 text-xs sm:text-sm">
              <div className="flex items-center justify-between gap-3">
                <dt className="text-[var(--muted)]">Penjualan Tunai (Cash)</dt>
                <dd className="shrink-0 font-semibold tabular-nums text-[var(--primary)]">
                  {salesAvailable ? formatRp(salesSummary.cash) : '—'}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-[var(--muted)]">QRIS &amp; Transfer</dt>
                <dd className="shrink-0 font-semibold tabular-nums text-[var(--primary)]">
                  {salesAvailable ? formatRp(salesSummary.qris) : '—'}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-[var(--muted)]">Laci = Modal + Tunai</dt>
                <dd className="shrink-0 font-semibold tabular-nums text-[var(--heading)]">
                  {estimatedCash === undefined ? '—' : formatRp(estimatedCash)}
                </dd>
              </div>
            </dl>

            <Separator className="my-4 bg-[var(--border)]" />

            <p className="text-xs leading-relaxed text-[var(--muted)]">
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
        <SectionCard title="Current session">
          {activeSessionQuery.isLoading ? (
            <p className="py-5 text-sm text-[var(--muted)]">
              Loading cashier session...
            </p>
          ) : activeSessionQuery.isError ? (
            <div className="flex flex-col items-start gap-3 py-4">
              <p className="text-sm text-[var(--status-danger)]">
                Unable to load cashier documents.
              </p>
              <AppButton
                variant="secondary"
                onClick={() => void activeSessionQuery.refetch()}
              >
                Retry
              </AppButton>
            </div>
          ) : (
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="font-medium">No cashier session is open</p>
                <p className="mt-1 text-sm text-[var(--muted)]">
                  Add the starting cash amount. Opening stock counts are
                  optional.
                </p>
              </div>
              <AppButton
                onClick={() => setOpeningDialogOpen(true)}
                disabled={!storeId || openMutation.isPending}
              >
                <LogIn size={15} />
                <span className="ml-2">Open cashier</span>
              </AppButton>
            </div>
          )}
        </SectionCard>
      )}

      {isStoreAdmin && (
        <SectionCard
          title="Session Documents"
          description={`Rekam jejak pembukaan, penutupan, dan selisih kas untuk ${currentStoreQuery.data?.name ?? 'toko ini'}.`}
          flush
          actionStackOnMobile
          action={
            <div className="flex w-full min-w-0 flex-col gap-2 sm:flex-row sm:items-center xl:w-auto">
              <label className="relative block w-full min-w-0 sm:w-[210px]">
                <Search
                  size={15}
                  aria-hidden="true"
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--muted)]"
                />
                <Input
                  type="search"
                  aria-label="Cari ID, kasir, catatan"
                  placeholder="Cari ID, kasir, catatan..."
                  value={sessionSearch}
                  onChange={(event) => {
                    setSessionSearch(event.target.value);
                    setSessionPagination((current) => ({
                      ...current,
                      pageIndex: 0,
                    }));
                  }}
                  className="h-9 rounded-xl border-[var(--border)] pl-9 text-sm"
                />
              </label>
              <fieldset className="flex w-full shrink-0 items-center rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] p-1 sm:w-auto">
                <legend className="sr-only">Status sesi</legend>
                {SESSION_STATUS_OPTIONS.map(({ value, label }) => (
                  <label key={value} className="relative flex-1 sm:flex-none">
                    <input
                      type="radio"
                      name="cashier-session-status"
                      value={value}
                      checked={sessionStatusFilter === value}
                      onChange={() => {
                        setSessionStatusFilter(value);
                        setSessionPagination((current) => ({
                          ...current,
                          pageIndex: 0,
                        }));
                      }}
                      className="peer sr-only"
                    />
                    <span className="flex min-h-8 cursor-pointer items-center justify-center whitespace-nowrap rounded-lg px-3 text-xs font-medium text-[var(--muted)] transition-colors peer-checked:bg-[var(--card)] peer-checked:text-[var(--heading)] peer-checked:shadow-sm peer-focus-visible:outline-none peer-focus-visible:ring-2 peer-focus-visible:ring-[var(--accent)]">
                      {label}
                    </span>
                  </label>
                ))}
              </fieldset>
            </div>
          }
        >
          {sessionListIsLoading ? (
            <p className="border-t border-[var(--border)] px-5 py-8 text-center text-sm text-[var(--muted)]">
              Memuat sesi kasir...
            </p>
          ) : sessionListIsError ? (
            <div
              className="flex flex-col items-center gap-3 border-t border-[var(--border)] px-5 py-8 text-center"
              role="alert"
            >
              <p className="text-sm text-[var(--status-danger)]">
                Gagal memuat dokumen sesi kasir.
              </p>
              <AppButton
                variant="secondary"
                onClick={() =>
                  void (isSearchingSessions
                    ? allSessionsQuery.refetch()
                    : sessionsQuery.refetch())
                }
              >
                Coba lagi
              </AppButton>
            </div>
          ) : totalSessions === 0 ? (
            <div className="flex flex-col items-center gap-3 border-t border-[var(--border)] px-5 py-8 text-center">
              <p className="text-sm text-[var(--muted)]">
                {hasSessionFilters
                  ? 'Tidak ada sesi yang sesuai dengan pencarian atau filter.'
                  : 'No cashier documents yet.'}
              </p>
              {hasSessionFilters && (
                <AppButton variant="secondary" onClick={resetSessionFilters}>
                  Reset filter
                </AppButton>
              )}
            </div>
          ) : (
            <>
              <div className="border-t border-[var(--border)]">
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
              <TablePagination
                table={sessionsTable}
                className="hidden md:flex"
                pagination={sessionPagination}
                totalItems={totalSessions}
                onPageChange={(pageIndex) =>
                  setSessionPagination((current) => ({ ...current, pageIndex }))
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
                  setSessionPagination((current) => ({ ...current, pageIndex }))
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
          setOpeningCash('');
          setOpeningStockRows([]);
        }}
        title="Open cashier"
        description="Record the cash float and, optionally, opening stock counts."
        size="lg"
      >
        <div className="space-y-2.5 pb-2">
          <label className="block text-sm font-medium text-[var(--primary)]">
            Starting cash
            <span className="mt-1.5 flex h-12 items-center overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--card)] transition focus-within:border-[var(--accent)] focus-within:ring-2 focus-within:ring-[var(--accent)]/20">
              <span className="pl-3 text-sm text-[var(--muted)]">Rp</span>
              <input
                type="number"
                min="0"
                step="1"
                inputMode="numeric"
                value={openingCash}
                onChange={(event) => setOpeningCash(event.target.value)}
                className="h-full min-w-0 flex-1 bg-transparent px-3 text-right text-base font-semibold tabular-nums text-[var(--primary)] outline-none"
                aria-label="Starting cash for the session"
                placeholder="0"
              />
            </span>
          </label>
          {productsQuery.isError && (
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
                onClick={() => void productsQuery.refetch()}
              >
                Retry
              </AppButton>
            </div>
          )}
          <div className="overflow-x-auto border-y border-[var(--border)]">
            <Table className="w-full table-fixed">
              <TableHeader className="bg-[var(--surface-muted)]">
                <TableRow>
                  <TableHead className="h-9 w-[58%] px-3">Item / bin</TableHead>
                  <TableHead className="h-9 w-[26%] px-2">
                    <span className="block leading-4">Count</span>
                  </TableHead>
                  <TableHead className="h-9 w-11 px-0">
                    <span className="sr-only">Actions</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {openingStockRows.length ? (
                  openingStockRows.map((row) => {
                    const item = availableItems.find(
                      (candidate) => candidate.id === row.itemId,
                    );

                    return (
                      <TableRow key={row.id}>
                        <TableCell className="px-2 py-1.5">
                          <AppSelect
                            value={row.itemId}
                            onValueChange={(itemId) =>
                              selectOpeningItem(row.id, itemId)
                            }
                            options={openingItemOptions(row.id)}
                            floating
                            compact
                            placeholder={
                              productsQuery.isLoading
                                ? 'Loading items...'
                                : 'Select item'
                            }
                            disabled={productsQuery.isLoading}
                            aria-label={`Select item for row ${row.id}`}
                          />
                        </TableCell>
                        <TableCell className="px-2 py-1.5">
                          <input
                            type="number"
                            min="0"
                            step="any"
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
                            className="h-11 w-full min-w-0 rounded-[8px] border border-[var(--border)] bg-[var(--surface-muted)] px-2 text-right text-sm text-[var(--primary)] outline-none focus:border-[var(--accent)] disabled:cursor-not-allowed disabled:opacity-50"
                            aria-label={
                              item
                                ? `Physical count for ${item.name}`
                                : `Physical count for row ${row.id}`
                            }
                          />
                        </TableCell>
                        <TableCell className="px-0 py-1">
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
                            className="inline-flex h-11 w-11 items-center justify-center rounded-full text-[var(--muted)] hover:bg-[var(--status-danger)]/10 hover:text-[var(--status-danger)]"
                          >
                            <Trash2 size={15} />
                          </button>
                        </TableCell>
                      </TableRow>
                    );
                  })
                ) : (
                  <TableRow>
                    <TableCell
                      colSpan={3}
                      className="h-14 text-center text-sm text-[var(--muted)]"
                    >
                      No items yet. Add a row to start.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>

          <div className="flex items-center justify-between gap-3">
            <span className="text-xs text-[var(--muted)]">
              {openingStockRows.filter((row) => row.itemId).length} opening
              items
            </span>
            <AppButton
              variant="secondary"
              onClick={addOpeningRow}
              disabled={
                productsQuery.isLoading ||
                productsQuery.isError ||
                selectableItems.length === 0
              }
            >
              <Plus size={15} />
              <span className="ml-2">Add row</span>
            </AppButton>
          </div>

          <div className="sticky bottom-0 z-10 -mx-5 -mb-4 space-y-3 border-t border-[var(--border)] bg-[var(--card)] px-5 pb-4 pt-3">
            <p className="text-xs text-[var(--muted)]">
              Cashier: {user?.username ?? '—'}
            </p>
            <div className="flex justify-end gap-2">
              <AppButton
                variant="secondary"
                onClick={() => {
                  setOpeningDialogOpen(false);
                  setOpeningCash('');
                  setOpeningStockRows([]);
                }}
              >
                Cancel
              </AppButton>
              <AppButton
                onClick={() => void handleOpenCashier()}
                disabled={openMutation.isPending}
              >
                <LogIn size={15} />
                <span className="ml-2">
                  {openMutation.isPending ? 'Opening...' : 'Create session'}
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
            canCloseSession &&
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
