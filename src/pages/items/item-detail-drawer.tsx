import { useNavigate } from 'react-router';
import {
  ArrowLeft,
  ArrowUpRight,
  Boxes,
  CircleDollarSign,
  History,
  Image as ImageIcon,
  Layers3,
  PencilLine,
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
  DrawerContent,
  DrawerFooter,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from '@/components/ui/drawer';
import { ProductImage } from '@/components/shared/product-image';
import type { ApiItem } from '@/lib/product/product-types';
import { formatRp } from '@/lib/transaction-utils';
import { formatItemType, formatUom } from './item-form-model';

type ItemDetailDrawerProps = {
  item: ApiItem | null;
  open: boolean;
  isMobile: boolean;
  onOpenChange: (open: boolean) => void;
  onEdit?: (item: ApiItem) => void;
};

function formatQuantity(value: number) {
  return new Intl.NumberFormat('id-ID', {
    maximumFractionDigits: 0,
  }).format(value);
}

function formatCreatedAt(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';

  return new Intl.DateTimeFormat('id-ID', {
    dateStyle: 'medium',
  }).format(date);
}

function formatAuditTimestamp(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';

  return new Intl.DateTimeFormat('id-ID', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date);
}

function formatMargin(basePrice: number, sellingPrice: number) {
  const margin = sellingPrice - basePrice;
  const amount = formatRp(margin);

  if (basePrice <= 0) return amount;

  const percentage = new Intl.NumberFormat('id-ID', {
    maximumFractionDigits: 1,
  }).format((margin / basePrice) * 100);

  return `${amount} (${percentage}%)`;
}

export function ItemDetailDrawer({
  item,
  open,
  isMobile,
  onOpenChange,
  onEdit,
}: ItemDetailDrawerProps) {
  const navigate = useNavigate();
  if (!item) return null;
  const unit = formatUom(item.bin?.uom ?? item.uom);
  const lastUpdated = formatCreatedAt(item.updatedAt);

  return (
    <Drawer
      open={open}
      onOpenChange={onOpenChange}
      swipeDirection={isMobile ? 'down' : 'right'}
    >
      <DrawerContent className="w-full md:w-120">
        <DrawerHeader className="shrink-0 border-b border-[var(--border)] px-4 py-3 text-left">
          <DrawerDescription className="mt-1 truncate text-sm text-left" >
            Item Detail
          </DrawerDescription>
          <div className="flex items-center justify-between gap-3">
            <DrawerTitle className="text-xl uppercase font-bold text-primary">
              {item.name}
            </DrawerTitle>
            <button
              type="button"
              onClick={() => onOpenChange(false)}
              aria-label="Close item details"
              className="inline-flex size-9 shrink-0 items-center justify-center rounded-full text-(--muted) transition hover:bg-[var(--surface-muted)] hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
            >
              <X size={16} aria-hidden="true" />
            </button>
          </div>
          <DrawerDescription className="mt-1 truncate text-left">
            {formatItemType(item.type)} {item.category ? `· ID: ${item.category.name}` : ""} · {item.uom}
          </DrawerDescription>
        </DrawerHeader>

        <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-4 py-3">
          <figure className="shrink-0 overflow-hidden rounded-xl border border-[var(--border)] bg-(--card)">
            <div className="relative grid aspect-[4/3] place-items-center bg-[var(--surface-muted)]">
              {item.imageFileId ? (
                <ProductImage
                  src={item.imageUrl ?? undefined}
                  fileId={item.imageFileId}
                  alt={item.name}
                  className="absolute inset-0 size-full object-contain"
                />
              ) : (
                <ImageIcon
                  aria-hidden="true"
                  className="size-8 text-(--muted)"
                />
              )}
            </div>
            <figcaption className="border-t border-[var(--border)] px-3 py-2  text-(--muted)">
              Foto item · {item.name}
            </figcaption>
          </figure>

          <section className="rounded-xl border border-[var(--border)] bg-[var(--surface-muted)]/50 p-3">
            <h3 className="flex items-center gap-2 font-bold uppercase tracking-wide text-primary">
              <Boxes
                size={15}
                aria-hidden="true"
                className="text-(--accent-strong)"
              />
              Informasi stok
            </h3>

            {item.isMaintainStock ? (
              <>
                <div className="mt-3">
                  <p className="text-2xl font-bold tabular-nums text-primary">
                    {formatQuantity(item.bin?.actualQty ?? 0)} {unit}
                  </p>
                  <p className="text-(--muted)">Stok aktual</p>
                </div>
                <dl className="mt-3 divide-y divide-[var(--border)] border-t border-[var(--border)]">
                  <div className="flex items-center justify-between gap-4 py-2.5">
                    <dt className="text-[11px] text-(--muted)">
                      Stok reserved
                    </dt>
                    <dd className="text-right text-sm font-semibold tabular-nums text-primary">
                      {formatQuantity(item.bin?.reservedQty ?? 0)} {unit}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-4 py-2.5">
                    <dt className="text-[11px] text-(--muted)">
                      Terakhir diperbarui
                    </dt>
                    <dd className="text-right text-sm font-semibold text-primary">
                      {lastUpdated}
                    </dd>
                  </div>
                </dl>
              </>
            ) : (
              <p className="mt-3 text-sm text-(--muted)">
                Stok tidak dilacak untuk item ini.
              </p>
            )}
          </section>

          <section className="rounded-xl border border-[var(--border)] bg-(--card) p-3">
            <h3 className="flex items-center gap-2  font-bold uppercase tracking-wide text-primary">
              <Layers3
                size={15}
                aria-hidden="true"
                className="text-(--accent-strong)"
              />
              Identitas & klasifikasi
            </h3>
            <dl className="mt-2 divide-y divide-[var(--border)]">
              <div className="flex items-center justify-between gap-4 py-2.5">
                <dt className="text-[11px] text-(--muted)">Nama item</dt>
                <dd className="wrap-break-word text-right text-sm font-semibold text-primary">
                  {item.name}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-4 py-2.5">
                <dt className="text-[11px] text-(--muted)">Tipe item</dt>
                <dd className="text-right text-sm font-semibold text-primary">
                  {formatItemType(item.type)}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-4 py-2.5">
                <dt className="text-[11px] text-(--muted)">Kategori</dt>
                <dd className="text-right text-sm font-medium text-primary">
                  {item.category?.name ?? 'Tanpa kategori'}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-4 py-2.5">
                <dt className="text-[11px] text-(--muted)">Satuan</dt>
                <dd className="text-right text-sm font-medium text-primary">
                  {unit}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-4 py-2.5">
                <dt className="text-[11px] text-(--muted)">
                  Visibilitas katalog
                </dt>
                <dd
                  className={`text-right text-sm font-semibold ${
                    item.status === 'active'
                      ? 'text-(--accent-strong)'
                      : 'text-(--muted)'
                  }`}
                >
                  {item.status === 'active'
                    ? 'Tampil di katalog'
                    : 'Tidak ditampilkan'}
                </dd>
              </div>
              <div className="py-2.5">
                <dt className="text-[11px] text-(--muted)">Deskripsi</dt>
                <dd className="mt-1 whitespace-pre-wrap wrap-break-word text-sm leading-5 text-primary">
                  {item.description?.trim() || 'Tidak ada deskripsi'}
                </dd>
              </div>
            </dl>
          </section>

          <section className="rounded-xl border border-[var(--border)] bg-(--card) p-3">
            <h3 className="flex items-center gap-2  font-bold uppercase tracking-wide text-primary">
              <CircleDollarSign
                size={15}
                aria-hidden="true"
                className="text-(--accent-strong)"
              />
              Harga & aturan
            </h3>
            <dl className="mt-2 divide-y divide-[var(--border)]">
              <div className="flex items-center justify-between gap-4 py-2.5">
                <dt className="text-[11px] text-(--muted)">
                  Harga beli (modal)
                </dt>
                <dd className="text-right text-sm font-semibold text-primary">
                  {formatRp(item.basePrice)}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-4 py-2.5">
                <dt className="text-[11px] text-(--muted)">Harga jual</dt>
                <dd className="text-right text-sm font-semibold text-primary">
                  {formatRp(item.sellingPrice)}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-4 py-2.5">
                <dt className="text-[11px] text-(--muted)">Margin</dt>
                <dd className="text-right text-sm font-semibold text-primary">
                  {formatMargin(item.basePrice, item.sellingPrice)}
                </dd>
              </div>
            </dl>
          </section>
          <section className="rounded-xl border border-[var(--border)] bg-(--card) p-3">
            <h3 className="flex items-center gap-2 font-bold uppercase tracking-wide text-primary">
              <History
                size={15}
                aria-hidden="true"
                className="text-(--accent-strong)"
              />
              Timeline
            </h3>
            <Timeline orientation="vertical" value={2} className="mt-3">
              <TimelineItem step={1}>
                <TimelineSeparator className="bg-[var(--border)]" />
                <TimelineIndicator className="border-[var(--accent-strong)] bg-[var(--surface-accent)]" />
                <TimelineHeader className="gap-1">
                  <TimelineTitle className="text-primary">
                    Item dibuat
                  </TimelineTitle>
                  <TimelineDate
                    dateTime={item.createdAt}
                    className="mb-0 mt-0.5 text-(--muted)"
                  >
                    {formatAuditTimestamp(item.createdAt)}
                  </TimelineDate>
                </TimelineHeader>
                <TimelineContent className="wrap-break-word text-(--muted)">
                  Dibuat oleh:{' '}
                  <span className="font-medium text-primary">
                    {item.creator?.username?.trim() || 'Tidak tersedia'}
                  </span>
                </TimelineContent>
              </TimelineItem>
              <TimelineItem step={2}>
                <TimelineSeparator className="bg-[var(--border)]" />
                <TimelineIndicator className="border-[var(--accent-strong)] bg-[var(--surface-accent)]" />
                <TimelineHeader className="gap-1">
                  <TimelineTitle className="text-primary">
                    Terakhir diperbarui
                  </TimelineTitle>
                  <TimelineDate
                    dateTime={item.updatedAt}
                    className="mb-0 mt-0.5 text-(--muted)"
                  >
                    {formatAuditTimestamp(item.updatedAt)}
                  </TimelineDate>
                </TimelineHeader>
              </TimelineItem>
            </Timeline>
          </section>
        </div>

        <DrawerFooter
          className={`grid shrink-0 gap-2 border-t border-[var(--border)] bg-(--card) px-3 py-3 ${
            onEdit ? 'grid-cols-3' : 'grid-cols-2'
          }`}
        >
          <AppButton
            variant="secondary"
            onClick={() =>
              navigate(`/stock-ledger?itemId=${encodeURIComponent(item.id)}`)
            }
          >
            <ArrowUpRight size={15} aria-hidden="true" />
            <span className="ml-1.5 whitespace-nowrap">Kartu stok</span>
          </AppButton>
          <AppButton variant="secondary" onClick={() => onOpenChange(false)}>
            <ArrowLeft size={15} aria-hidden="true" />
            <span className="ml-1.5 whitespace-nowrap">Kembali</span>
          </AppButton>
          {onEdit && (
            <AppButton variant="primary" onClick={() => onEdit(item)}>
              <PencilLine size={15} aria-hidden="true" />
              <span>Edit item</span>
            </AppButton>
          )}
        </DrawerFooter>
      </DrawerContent>
    </Drawer>
  );
}
