import { useState } from 'react';
import { useSearchParams } from 'react-router';
import { Boxes, ChevronDown, ChevronUp, Filter, RefreshCw } from 'lucide-react';
import { AppButton } from '../../components/ui/app-button';
import { PageHeader } from '../../components/ui/page-header';
import { useStockLedgerQuery } from '@/lib/stock/stock-store';
import { useProductsQuery } from '@/lib/product/product-store';
import {
  getCoreRowModel,
  getPaginationRowModel,
  useReactTable,
  type ColumnDef,
  type PaginationState,
} from '@tanstack/react-table';
import type { StockLedgerEntry } from '@/lib/stock/stock-types';
import type {
  StockLedgerDirection,
  StockLedgerFilters,
  StockLedgerReference,
} from '@/lib/stock/stock-types';
import { SectionCard } from '@/components/ui/section-card';
import { AppSelect } from '@/components/ui/app-select';
import { StockLedgerPagination } from './stock-ledger-pagination';
import { StockLedgerEntryDrawer } from './stock-ledger-detail';
import { TransactionsTable } from '../transactions/transactions-table';

const PAGE_SIZE = 10;
const DIRECTION_OPTIONS = [
  { value: '', label: 'Semua arah' },
  { value: 'in', label: 'Masuk' },
  { value: 'out', label: 'Keluar' },
];
const REFERENCE_OPTIONS = [
  { value: '', label: 'Semua referensi' },
  { value: 'sales_invoice', label: 'Penjualan' },
  { value: 'item', label: 'Item' },
  { value: 'pos_session', label: 'Sesi kasir' },
];

function isLedgerDirection(
  value: string | null,
): value is StockLedgerDirection {
  return value === 'in' || value === 'out';
}

function isLedgerReference(
  value: string | null,
): value is StockLedgerReference {
  return (
    value === 'sales_invoice' || value === 'item' || value === 'pos_session'
  );
}

export default function StockLedgerPage() {
  const [pagination, setPagination] = useState<PaginationState>({
    pageIndex: 0,
    pageSize: PAGE_SIZE,
  });
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [selectedEntry, setSelectedEntry] = useState<StockLedgerEntry | null>(
    null,
  );
  const [entryDrawerOpen, setEntryDrawerOpen] = useState(false);
  const [searchParams, setSearchParams] = useSearchParams();
  const productsQuery = useProductsQuery();
  const itemId = searchParams.get('itemId')?.trim() || undefined;
  const directionParam = searchParams.get('ledgerDirection');
  const referenceParam = searchParams.get('reference');
  const filters: StockLedgerFilters = {
    ...(itemId ? { itemId } : {}),
    ...(isLedgerDirection(directionParam)
      ? { ledgerDirection: directionParam }
      : {}),
    ...(isLedgerReference(referenceParam) ? { reference: referenceParam } : {}),
  };
  const activeFilterCount = Object.keys(filters).length;
  const query = useStockLedgerQuery(
    pagination.pageIndex + 1,
    pagination.pageSize,
    filters,
  );
  const ledger = query.data?.rows ?? [];
  const totalItems = query.data?.count ?? 0;
  const itemOptions = [
    { value: '', label: 'Semua item' },
    ...(productsQuery.data?.rows ?? []).map((item) => ({
      value: item.id,
      label: item.name,
    })),
  ];

  const updateFilter = (key: keyof StockLedgerFilters, value: string) => {
    const nextSearchParams = new URLSearchParams(searchParams);
    if (value) nextSearchParams.set(key, value);
    else nextSearchParams.delete(key);
    setSearchParams(nextSearchParams, { replace: true });
    setPagination((current) => ({ ...current, pageIndex: 0 }));
  };

  const clearFilters = () => {
    const nextSearchParams = new URLSearchParams(searchParams);
    nextSearchParams.delete('itemId');
    nextSearchParams.delete('ledgerDirection');
    nextSearchParams.delete('reference');
    setSearchParams(nextSearchParams, { replace: true });
    setPagination((current) => ({ ...current, pageIndex: 0 }));
  };

  const columns: ColumnDef<StockLedgerEntry>[] = [
    {
      header: 'Item',
      accessorKey: 'itemName',
      enableSorting: false,
      cell: ({ row }) => (
        <div className="min-w-0">
          <p className="truncate font-medium text-[var(--primary)]">
            {row.original.item.name}
          </p>
          <p className="truncate text-xs text-[var(--muted)]">
            {row.original.id}
          </p>
        </div>
      ),
    },
    {
      header: 'Movement',
      accessorKey: 'ledgerDirection',
      enableSorting: false,
      cell: ({ row }) => (
        <span className="text-sm text-[var(--muted)]">
          {row.original.ledgerDirection}
        </span>
      ),
    },
    {
      header: 'Qty',
      accessorKey: 'qty',
      enableSorting: false,
      cell: ({ row }) => {
        const isOut = row.original.ledgerDirection === 'out';
        return (
          <div
            className={`text-right text-sm font-semibold tabular-nums ${isOut ? 'text-[var(--status-danger)]' : 'text-[var(--status-success)]'}`}
          >
            {isOut ? '-' : '+'}
            {row.original.qty}
          </div>
        );
      },
    },
    {
      header: 'Reference',
      accessorKey: 'reference',
      enableSorting: false,
      cell: ({ row }) => (
        <span className="text-sm text-[var(--muted)]">
          {row.original.reference}
        </span>
      ),
    },
    {
      header: () => <div className="text-right">Date</div>,
      accessorKey: 'createdAt',
      enableSorting: false,
      cell: ({ row }) => (
        <div className="whitespace-nowrap text-right text-sm text-[var(--muted)]">
          {row.original.createdAt
            ? new Intl.DateTimeFormat('id-ID', {
                dateStyle: 'medium',
                timeStyle: 'short',
              }).format(new Date(row.original.createdAt))
            : '—'}
        </div>
      ),
    },
  ];
  const mobileColumns: ColumnDef<StockLedgerEntry>[] = [
    {
      accessorKey: 'itemName',
      header: 'Item',
      enableSorting: false,
      cell: ({ row }) => (
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-[var(--primary)]">
            {row.original.item.name}
          </p>
          <p className="truncate text-xs text-[var(--muted)]">
            {row.original.ledgerDirection} · {row.original.reference}
          </p>
        </div>
      ),
    },
    {
      accessorKey: 'qty',
      header: () => <span className="block text-right">Qty</span>,
      enableSorting: false,
      cell: ({ row }) => {
        const isOutDirection = row.original.ledgerDirection === 'out';
        return (
          <div
            className={`text-right text-sm font-semibold tabular-nums ${isOutDirection ? 'text-[var(--status-danger)]' : 'text-[var(--status-success)]'}`}
          >
            {isOutDirection ? '-' : '+'}
            {row.original.qty}
          </div>
        );
      },
    },
    {
      accessorKey: 'recordedAt',
      header: () => <span className="block text-right">Date</span>,
      enableSorting: false,
      cell: ({ row }) => (
        <div className="text-right text-xs leading-4 text-[var(--muted)]">
          {row.original.createdAt
            ? new Date(row.original.createdAt).toLocaleDateString('id-ID')
            : '—'}
          <br />
          {row.original.createdAt
            ? new Date(row.original.createdAt).toLocaleTimeString('id-ID', {
                hour: '2-digit',
                minute: '2-digit',
              })
            : ''}
        </div>
      ),
    },
  ];

  const table = useReactTable({
    data: ledger,
    columns,
    getCoreRowModel: getCoreRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    onPaginationChange: setPagination,
    manualPagination: true,
    rowCount: totalItems,
    getRowId: (entry) => entry.id,
    state: {
      pagination,
    },
  });
  const mobileTable = useReactTable({
    data: ledger,
    columns: mobileColumns,
    state: { pagination },
    onPaginationChange: setPagination,
    getCoreRowModel: getCoreRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    manualPagination: true,
    rowCount: totalItems,
    getRowId: (entry) => entry.id,
  });

  const handleRowClick = (entry: StockLedgerEntry) => {
    setSelectedEntry(entry);
    setEntryDrawerOpen(true);
  };

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Inventory"
        title="Stock ledger"
        description="Chronological inventory movements and balance changes."
      />
      <SectionCard
        title="Stock Ledger"
        description="Review movements for store items."
        flush
      >
        <div className="flex flex-col gap-3 px-5 pb-4">
          <div className="flex items-center justify-between gap-3 pb-3">
            <button
              type="button"
              className="inline-flex min-w-28 items-center justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--card)] px-3 py-2 text-sm font-medium text-[var(--primary)] transition hover:bg-[var(--surface-muted)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
              aria-label={
                activeFilterCount > 0
                  ? `Filter, ${activeFilterCount} active`
                  : 'Filter'
              }
              aria-expanded={filtersOpen}
              aria-controls="stock-ledger-filters"
              onClick={() => setFiltersOpen((open) => !open)}
            >
              <span className="flex items-center gap-2">
                <Filter size={15} aria-hidden="true" />
                Advanced Filter
                {activeFilterCount > 0 && (
                  <span className="rounded-full bg-[var(--accent-strong)] px-2 py-0.5 text-xs text-white">
                    {activeFilterCount}
                  </span>
                )}
              </span>
              {filtersOpen ? (
                <ChevronUp size={15} aria-hidden="true" />
              ) : (
                <ChevronDown size={15} aria-hidden="true" />
              )}
            </button>
            {activeFilterCount > 0 && (
              <button
                type="button"
                onClick={clearFilters}
                className="text-sm font-medium text-[var(--accent-strong)] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
              >
                Reset filter
              </button>
            )}
          </div>

          {filtersOpen && (
            <div
              id="stock-ledger-filters"
              className="grid gap-4 rounded-xl border border-[var(--border)] bg-(--surface-muted)/40 px-5 py-4 sm:grid-cols-3"
            >
              <div className="min-w-0">
                <p className="mb-1.5 text-sm font-medium text-[var(--primary)]">
                  Item
                </p>
                <AppSelect
                  value={itemId ?? ''}
                  valueLabel={itemId ? 'Item terpilih' : undefined}
                  options={itemOptions}
                  onValueChange={(value) => updateFilter('itemId', value)}
                  aria-label="Filter by item"
                  disabled={productsQuery.isLoading || productsQuery.isError}
                  compact
                  floating
                />
                {productsQuery.isError && (
                  <p
                    role="alert"
                    className="mt-1 text-xs text-[var(--status-danger)]"
                  >
                    Daftar item gagal dimuat. Coba muat ulang halaman.
                  </p>
                )}
              </div>
              <div className="min-w-0">
                <p className="mb-1.5 text-sm font-medium text-[var(--primary)]">
                  Arah mutasi
                </p>
                <AppSelect
                  value={filters.ledgerDirection ?? ''}
                  options={DIRECTION_OPTIONS}
                  onValueChange={(value) =>
                    updateFilter('ledgerDirection', value)
                  }
                  aria-label="Filter by movement direction"
                  compact
                  floating
                />
              </div>
              <div className="min-w-0">
                <p className="mb-1.5 text-sm font-medium text-[var(--primary)]">
                  Referensi
                </p>
                <AppSelect
                  value={filters.reference ?? ''}
                  options={REFERENCE_OPTIONS}
                  onValueChange={(value) => updateFilter('reference', value)}
                  aria-label="Filter by reference"
                  compact
                  floating
                />
              </div>
            </div>
          )}
        </div>

        {query.isError ? (
          <section className="border-t border-[var(--border)] px-5 py-10 text-center text-[var(--primary)]">
            <p className="font-medium">Unable to load stock movements</p>
            <p className="mt-1 text-sm text-[var(--muted)]">
              Check the inventory service, then retry.
            </p>
            <AppButton variant="secondary" onClick={() => void query.refetch()}>
              <RefreshCw size={14} className="mr-1.5" />
              Retry
            </AppButton>
          </section>
        ) : query.isLoading ? (
          <section className="border-t border-[var(--border)] px-5 py-10 text-center text-sm text-[var(--muted)]">
            Loading movement stream…
          </section>
        ) : ledger.length === 0 ? (
          <section className="flex flex-col items-center gap-2 border-t border-[var(--border)] px-5 py-12 text-center text-[var(--muted)]">
            <Boxes size={24} className="text-[var(--accent)]" />
            <p className="font-medium text-[var(--primary)]">
              No stock movements found
            </p>
            <p className="text-sm text-[var(--muted)]">
              New inventory entries will appear here.
            </p>
          </section>
        ) : (
          <>
            <TransactionsTable
              desktopTable={table}
              mobileTable={mobileTable}
              onRowClick={handleRowClick}
            />
            <StockLedgerPagination table={table} />
          </>
        )}
      </SectionCard>
      <StockLedgerEntryDrawer
        entry={selectedEntry}
        open={entryDrawerOpen}
        onOpenChange={setEntryDrawerOpen}
      />
    </div>
  );
}
