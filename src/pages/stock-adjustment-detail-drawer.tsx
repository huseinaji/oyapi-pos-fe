import {
  ArrowDownToLine,
  ArrowUpFromLine,
  Boxes,
  CalendarClock,
  FileText,
  History,
  X,
  type LucideIcon,
} from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import {
  Timeline,
  TimelineContent,
  TimelineDate,
  TimelineHeader,
  TimelineIndicator,
  TimelineItem,
  TimelineSeparator,
  TimelineTitle,
} from '@/components/reui/timeline';
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from '@/components/ui/drawer';
import { useIsMobile } from '@/hooks/use-mobile';
import { ItemDetailDrawer } from '@/pages/items/item-detail-drawer';
import type { ApiItem } from '@/lib/product/product-types';
import type { StockAdjustment } from '@/lib/stock-adjustment/stock-adjustment-types';

type StockAdjustmentDetailDrawerProps = {
  adjustment: StockAdjustment | null;
  productsById: ReadonlyMap<string, ApiItem>;
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

function formatDate(value?: string) {
  if (!value) return '—';

  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? '—'
    : new Intl.DateTimeFormat('id-ID', {
        dateStyle: 'medium',
        timeStyle: 'short',
      }).format(date);
}

function DetailRow({
  icon: Icon,
  label,
  value,
}: {
  icon?: LucideIcon;
  label: string;
  value: string;
}) {
  return (
    <div className="flex items-start justify-between gap-4 py-3">
      <dt className="flex min-w-0 items-center gap-2 text-sm text-[var(--muted)]">
        {Icon && <Icon size={14} aria-hidden="true" />}
        {label}
      </dt>
      <dd className="max-w-[60%] break-words text-right text-sm font-medium text-[var(--primary)]">
        {value || '—'}
      </dd>
    </div>
  );
}

export function StockAdjustmentDetailDrawer({
  adjustment,
  productsById,
  open,
  onOpenChange,
}: StockAdjustmentDetailDrawerProps) {
  const isMobile = useIsMobile();
  const [viewingItem, setViewingItem] = useState<ApiItem | null>(null);

  const openItemDetail = (itemId: string) => {
    const item = productsById.get(itemId);
    if (!item) {
      toast.error('Detail item tidak tersedia', {
        description: 'Muat ulang daftar barang, lalu coba lagi.',
      });
      return;
    }

    setViewingItem(item);
  };

  return (
    <Drawer
      open={open}
      onOpenChange={onOpenChange}
      showSwipeHandle={isMobile}
      swipeDirection={isMobile ? 'down' : 'right'}
    >
      <DrawerContent className="w-full md:w-[30rem]">
        {adjustment && (
          <>
            <DrawerHeader className="gap-3 px-5 pt-5">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-medium uppercase tracking-[0.16em] text-[var(--muted)]">
                    Stock adjustment detail
                  </p>
                  <DrawerTitle className="mt-1 break-all text-left text-lg font-semibold text-[var(--primary)]">
                    {adjustment.id}
                  </DrawerTitle>
                </div>
                <button
                  type="button"
                  onClick={() => onOpenChange(false)}
                  aria-label="Tutup detail stock adjustment"
                  className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[var(--border)] text-[var(--muted)] transition hover:bg-[var(--surface-muted)] hover:text-[var(--primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
                >
                  <X size={16} aria-hidden="true" />
                </button>
              </div>
              <DrawerDescription className="text-left">
                {adjustment.type === 'receive' ? 'Stock masuk' : 'Stock keluar'}
              </DrawerDescription>
            </DrawerHeader>

            <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-4 py-3">
              <section className="rounded-xl border border-[var(--border)] bg-[var(--surface-muted)]/50 p-3">
                <div className="flex items-center justify-between gap-3">
                  <h3 className="flex items-center gap-2 font-bold uppercase tracking-wide text-[var(--primary)]">
                    <Boxes
                      size={15}
                      aria-hidden="true"
                      className="text-[var(--accent-strong)]"
                    />
                    Barang
                  </h3>
                  <span className="text-xs tabular-nums text-[var(--muted)]">
                    {adjustment.items.length} barang
                  </span>
                </div>
                <div className="mt-2 overflow-x-auto">
                  <table className="w-full min-w-72 table-fixed text-left">
                    <thead className="border-b border-[var(--border)]">
                      <tr>
                        <th className="py-2.5 pr-3 text-xs font-medium text-[var(--muted)]">
                          Nama barang
                        </th>
                        <th className="w-28 py-2.5 text-right text-xs font-medium text-[var(--muted)]">
                          Perubahan
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border)]">
                      {adjustment.items.length === 0 ? (
                        <tr>
                          <td
                            colSpan={2}
                            className="py-6 text-center text-sm text-[var(--muted)]"
                          >
                            Tidak ada detail barang pada adjustment ini.
                          </td>
                        </tr>
                      ) : (
                        adjustment.items.map((item, index) => (
                          <tr key={item.id ?? `${item.itemId}-${index}`}>
                            <td className="min-w-0 py-3 pr-3">
                              <button
                                type="button"
                                onClick={() => openItemDetail(item.itemId)}
                                aria-label={`Lihat detail item ${item.items?.name ?? item.itemId}`}
                                className="block max-w-full break-words text-left text-sm font-medium text-[var(--accent-strong)] underline-offset-2 transition hover:underline focus-visible:rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
                              >
                                {item.items?.name ?? item.itemId}
                              </button>
                              {item.items?.description && (
                                <p className="mt-0.5 line-clamp-2 text-xs text-[var(--muted)]">
                                  {item.items.description}
                                </p>
                              )}
                            </td>
                            <td className="py-3 text-right">
                              <span
                                className={`whitespace-nowrap text-sm font-semibold tabular-nums ${
                                  adjustment.type === 'receive'
                                    ? 'text-[var(--status-success)]'
                                    : 'text-[var(--status-danger)]'
                                }`}
                              >
                                {adjustment.type === 'receive' ? '+' : '−'}
                                {new Intl.NumberFormat('id-ID').format(
                                  item.qty,
                                )}{' '}
                                {item.items?.uom ?? ''}
                              </span>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </section>

              <section className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-3">
                <h3 className="flex items-center gap-2 font-bold uppercase tracking-wide text-[var(--primary)]">
                  <FileText
                    size={15}
                    aria-hidden="true"
                    className="text-[var(--accent-strong)]"
                  />
                  Informasi adjustment
                </h3>
                <dl className="mt-2 divide-y divide-[var(--border)]">
                  <DetailRow
                    icon={
                      adjustment.type === 'receive'
                        ? ArrowDownToLine
                        : ArrowUpFromLine
                    }
                    label="Tipe"
                    value={
                      adjustment.type === 'receive'
                        ? 'Stock masuk'
                        : 'Stock keluar'
                    }
                  />
                  {adjustment.remarks?.trim() && (
                    <div className="py-3">
                      <dt className="flex items-center gap-2 text-sm text-[var(--muted)]">
                        <FileText size={14} aria-hidden="true" />
                        Catatan
                      </dt>
                      <dd className="mt-1 whitespace-pre-wrap break-words text-left text-sm leading-5 text-[var(--primary)]">
                        {adjustment.remarks.trim()}
                      </dd>
                    </div>
                  )}
                </dl>
              </section>

              <section className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-3">
                <h3 className="flex items-center gap-2 font-bold uppercase tracking-wide text-[var(--primary)]">
                  <History
                    size={15}
                    aria-hidden="true"
                    className="text-[var(--accent-strong)]"
                  />
                  Timeline
                </h3>
                <Timeline orientation="vertical" value={2} className="mt-3">
                  <TimelineItem step={1}>
                    <TimelineSeparator className="bg-[var(--border)]" />
                    <TimelineIndicator className="border-[var(--accent-strong)] bg-[var(--surface-accent)]" />
                    <TimelineHeader className="gap-1">
                      <TimelineTitle className="text-[var(--primary)]">
                        Dibuat
                      </TimelineTitle>
                      <TimelineDate
                        dateTime={adjustment.createdAt}
                        className="mb-0 mt-0.5 text-[var(--muted)]"
                      >
                        {formatDate(adjustment.createdAt)}
                      </TimelineDate>
                    </TimelineHeader>
                    <TimelineContent className="flex items-center gap-2 text-[var(--muted)]">
                      <CalendarClock size={14} aria-hidden="true" />
                      Stock adjustment dibuat
                    </TimelineContent>
                  </TimelineItem>
                  <TimelineItem step={2}>
                    <TimelineSeparator className="bg-[var(--border)]" />
                    <TimelineIndicator className="border-[var(--accent-strong)] bg-[var(--surface-accent)]" />
                    <TimelineHeader className="gap-1">
                      <TimelineTitle className="text-[var(--primary)]">
                        Diperbarui
                      </TimelineTitle>
                      <TimelineDate
                        dateTime={adjustment.updatedAt}
                        className="mb-0 mt-0.5 text-[var(--muted)]"
                      >
                        {formatDate(adjustment.updatedAt)}
                      </TimelineDate>
                    </TimelineHeader>
                    <TimelineContent className="text-[var(--muted)]">
                      Informasi terakhir diperbarui
                    </TimelineContent>
                  </TimelineItem>
                </Timeline>
              </section>
            </div>

            {viewingItem && (
              <ItemDetailDrawer
                item={viewingItem}
                open
                isMobile={isMobile}
                onOpenChange={(isOpen) => {
                  if (!isOpen) setViewingItem(null);
                }}
              />
            )}
          </>
        )}
      </DrawerContent>
    </Drawer>
  );
}
