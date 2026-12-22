import {
  ArrowDownLeft,
  ArrowUpRight,
  Boxes,
  CalendarClock,
  FileText,
  Hash,
  History,
  Landmark,
  Link2,
  X,
} from 'lucide-react';

import { AppButton } from '@/components/ui/app-button';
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
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
} from '@/components/ui/drawer';
import { useIsMobile } from '@/hooks/use-mobile';
import type { StockLedgerEntry } from '@/lib/stock/stock-types';

type StockLedgerEntryDrawerProps = {
  entry: StockLedgerEntry | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

function formatLedgerDate(value?: string) {
  if (!value) return '—';

  return new Intl.DateTimeFormat('id-ID', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(value));
}

export function StockLedgerEntryDrawer({
  entry,
  open,
  onOpenChange,
}: StockLedgerEntryDrawerProps) {
  const isMobile = useIsMobile();
  const isIncrease = entry?.ledgerDirection === 'in';

  return (
    <Drawer
      open={open}
      onOpenChange={onOpenChange}
      showSwipeHandle={isMobile}
      swipeDirection={isMobile ? 'down' : 'right'}
    >
      <DrawerContent className="w-full md:w-[30rem]">
        {entry && (
          <>
            <DrawerHeader className="shrink-0 gap-3 border-b border-[var(--border)] px-4 py-3">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-medium uppercase tracking-[0.18em] text-[var(--muted)]">
                    Stock Ledger Detail
                  </p>
                  <DrawerTitle className="mt-1 line-clamp-2 text-left text-lg font-semibold text-[var(--primary)]">
                    {entry.item.name}
                  </DrawerTitle>
                </div>
                <DrawerClose>
                  <button
                    type="button"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface-muted)] text-[var(--muted)] transition hover:text-[var(--primary)]"
                    aria-label="Close movement details"
                  >
                    <X size={16} />
                  </button>
                </DrawerClose>
              </div>
              <DrawerDescription className="text-left text-sm text-[var(--muted)]">
                {entry.reference || 'Inventory update'} ·{' '}
                {entry.ledgerDirection || 'Stock'}
              </DrawerDescription>
            </DrawerHeader>

            <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-4 py-3">
              <section className="rounded-xl border border-[var(--border)] bg-[var(--surface-muted)]/50 p-3">
                <h3 className="flex items-center gap-2 font-bold uppercase tracking-wide text-[var(--primary)]">
                  <Boxes
                    size={15}
                    aria-hidden="true"
                    className="text-[var(--accent-strong)]"
                  />
                  Quantity
                </h3>
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <div
                      className={`mt-3 text-2xl font-semibold tabular-nums ${isIncrease ? 'text-[var(--status-success)]' : 'text-[var(--status-danger)]'}`}
                    >
                      {isIncrease ? '+' : '-'}
                      {Math.abs(entry.qty)}
                    </div>
                  </div>
                  <div
                    className={`inline-flex h-11 w-11 items-center justify-center rounded-full ${isIncrease ? 'bg-[var(--status-success)]/10 text-[var(--status-success)]' : 'bg-[var(--status-danger)]/10 text-[var(--status-danger)]'}`}
                  >
                    {isIncrease ? (
                      <ArrowUpRight size={18} />
                    ) : (
                      <ArrowDownLeft size={18} />
                    )}
                  </div>
                </div>
              </section>

              <section className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-3">
                <h3 className="flex items-center gap-2 font-bold uppercase tracking-wide text-[var(--primary)]">
                  <Landmark
                    size={15}
                    aria-hidden="true"
                    className="text-[var(--accent-strong)]"
                  />
                  Movement
                </h3>
                <dl className="mt-2 divide-y divide-[var(--border)]">
                  <div className="flex items-center justify-between gap-4 py-2.5">
                    <dt className="flex items-center gap-2 text-sm text-[var(--muted)]">
                      <Boxes size={14} aria-hidden="true" />
                      Movement type
                    </dt>
                    <dd className="text-right text-sm font-medium text-[var(--primary)]">
                      {entry.ledgerDirection || 'Stock'}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-4 py-2.5">
                    <dt className="flex items-center gap-2 text-sm text-[var(--muted)]">
                      <Landmark size={14} aria-hidden="true" />
                      Balance after
                    </dt>
                    <dd className="text-right text-sm font-medium text-[var(--primary)]">
                      {entry.balanceAfter ?? '—'}
                    </dd>
                  </div>
                </dl>
              </section>

              <section className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-3">
                <h3 className="flex items-center gap-2 font-bold uppercase tracking-wide text-[var(--primary)]">
                  <FileText
                    size={15}
                    aria-hidden="true"
                    className="text-[var(--accent-strong)]"
                  />
                  Reference
                </h3>
                <dl className="mt-2 divide-y divide-[var(--border)]">
                  <div className="flex items-center justify-between gap-4 py-2.5">
                    <dt className="flex items-center gap-2 text-sm text-[var(--muted)]">
                      <FileText size={14} aria-hidden="true" />
                      Reference
                    </dt>
                    <dd className="max-w-[55%] break-all text-right text-sm font-medium text-[var(--primary)]">
                      {entry.reference || '—'}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-4 py-2.5">
                    <dt className="flex shrink-0 items-center gap-2 text-sm text-[var(--muted)]">
                      <Link2 size={14} aria-hidden="true" />
                      Reference ID
                    </dt>
                    <dd
                      className="max-w-[60%] break-all text-right text-xs font-medium text-[var(--primary)]"
                      title={entry.referenceId || undefined}
                    >
                      {entry.referenceId || '—'}
                    </dd>
                  </div>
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
                <Timeline orientation="vertical" value={1} className="mt-3">
                  <TimelineItem step={1}>
                    <TimelineSeparator className="bg-[var(--border)]" />
                    <TimelineIndicator className="border-[var(--accent-strong)] bg-[var(--surface-accent)]" />
                    <TimelineHeader className="gap-1">
                      <TimelineTitle className="text-[var(--primary)]">
                        Recorded
                      </TimelineTitle>
                      <TimelineDate
                        dateTime={entry.createdAt}
                        className="mb-0 mt-0.5 text-[var(--muted)]"
                      >
                        {formatLedgerDate(entry.createdAt)}
                      </TimelineDate>
                    </TimelineHeader>
                    <TimelineContent className="flex items-center gap-2 text-[var(--muted)]">
                      <CalendarClock size={14} aria-hidden="true" />
                      Stock movement recorded
                    </TimelineContent>
                  </TimelineItem>
                </Timeline>
                <dl className="mt-2 divide-y divide-[var(--border)] border-t border-[var(--border)]">
                  <div className="flex items-center justify-between gap-4 py-2.5">
                    <dt className="flex items-center gap-2 text-sm text-[var(--muted)]">
                      <Hash size={14} aria-hidden="true" />
                      Entry ID
                    </dt>
                    <dd className="max-w-[60%] break-all text-right text-xs font-medium text-[var(--primary)]">
                      {entry.id}
                    </dd>
                  </div>
                </dl>
              </section>
            </div>

            <DrawerFooter className="shrink-0 flex-row justify-end border-t border-[var(--border)] bg-[var(--card)] px-4 py-3">
              <DrawerClose>
                <AppButton variant="secondary">Close</AppButton>
              </DrawerClose>
            </DrawerFooter>
          </>
        )}
      </DrawerContent>
    </Drawer>
  );
}
