import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Plus,
  Minus,
  Search,
  RotateCcw,
  Package,
  Keyboard,
  TriangleAlert,
} from 'lucide-react';
import { useNavigate } from 'react-router';
import { AppButton } from '../components/ui/app-button';
import { PageHeader } from '../components/ui/page-header';
import { Card, CardContent, CardFooter } from '../components/ui/card';
import { useCartStore } from '../stores/cart-store';
import { useSettingsStore } from '../stores/settings-store';
import { formatRp } from '../lib/transaction-utils';
import { ProductGridSkeleton } from '../components/ui/skeleton';
import { ProductImage } from '@/components/shared/product-image';
import { usePosProductsQuery } from '@/lib/product/product-store';
import { useMeQuery } from '@/lib/auth/auth-store';
import type { Product } from '../types/inde';
import {
  CheckoutSuccessDialog,
  CartDrawer,
  CartPanel,
  showInsufficientStockToast,
  useCheckout,
} from './pos-checkout';

const UNCATEGORIZED_CATEGORY_KEY = 'uncategorized';

function getProductCategoryKey(
  product: Pick<Product, 'category' | 'categoryId'>,
) {
  if (product.categoryId) return `id:${product.categoryId}`;
  const category = product.category?.trim();
  if (category) return `name:${category}`;
  return UNCATEGORIZED_CATEGORY_KEY;
}

// ---------------------------------------------------------------------------
// Main page
// ---------------------------------------------------------------------------

export default function PosPage() {
  const navigate = useNavigate();
  const { addItem, recalculate, updateQty } = useCartStore();
  const {
    data: products = [],
    isLoading: isProductsLoading,
    isError: isProductsError,
    error: productsError,
    refetch: refetchProducts,
  } = usePosProductsQuery();
  const { settings } = useSettingsStore();
  const { data: currentUser } = useMeQuery();
  const storeId = currentUser?.store?.storeId;

  useEffect(() => {
    recalculate();
  }, [recalculate]);

  const [search, setSearch] = useState('');
  const [selectedCategoryKey, setSelectedCategoryKey] = useState<string | null>(
    null,
  );
  const [lastAddedId, setLastAddedId] = useState<string | null>(null);
  const [focusedProductIndex, setFocusedProductIndex] = useState(-1);

  const searchRef = useRef<HTMLInputElement>(null);
  const productButtonRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const lastAddedTimeout = useRef<number | null>(null);
  const checkout = useCheckout({ products, storeId, settings, navigate });

  useEffect(
    () => () => {
      if (lastAddedTimeout.current !== null) {
        window.clearTimeout(lastAddedTimeout.current);
      }
    },
    [],
  );

  // Ctrl/Cmd+K → focus search
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault();
        searchRef.current?.focus();
        searchRef.current?.select();
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, []);

  const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      const next =
        focusedProductIndex < availableProducts.length - 1
          ? focusedProductIndex + 1
          : 0;
      setFocusedProductIndex(next);
      productButtonRefs.current[next]?.focus();
    }
  };

  const handleProductKeyDown = (
    e: React.KeyboardEvent<HTMLButtonElement>,
    index: number,
  ) => {
    const count = availableProducts.length;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      const next = index < count - 1 ? index + 1 : 0;
      setFocusedProductIndex(next);
      productButtonRefs.current[next]?.focus();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      const prev = index > 0 ? index - 1 : count - 1;
      setFocusedProductIndex(prev);
      productButtonRefs.current[prev]?.focus();
    } else if (e.key === 'Escape') {
      setFocusedProductIndex(-1);
      searchRef.current?.focus();
    }
  };

  const availableProducts = useMemo(
    () =>
      products.filter((p) => {
        const matchesSearch = `${p.name} ${p.id}`
          .toLowerCase()
          .includes(search.toLowerCase());
        const matchesCategory =
          selectedCategoryKey === null ||
          getProductCategoryKey(p) === selectedCategoryKey;
        return matchesSearch && matchesCategory;
      }),
    [products, search, selectedCategoryKey],
  );

  const categoryOptions = useMemo(() => {
    const categories = new Map<string, { name: string; count: number }>();
    for (const product of products) {
      const key = getProductCategoryKey(product);
      const category = categories.get(key);
      if (category) {
        category.count += 1;
      } else {
        categories.set(key, {
          name: product.category?.trim() || 'Uncategorized',
          count: 1,
        });
      }
    }
    return [...categories].map(([id, category]) => ({
      id,
      ...category,
    }));
  }, [products]);

  const handleAddProduct = (productId: string) => {
    const product = products.find((p) => p.id === productId);
    if (!product) return;
    const cartItems = useCartStore.getState().items;
    if (product.stock <= 0) {
      showInsufficientStockToast(`${product.name} is out of stock.`);
      return;
    }
    const inCart = cartItems.find((i) => i.id === productId);
    if (inCart && inCart.quantity >= product.stock) {
      showInsufficientStockToast(
        `${product.name} has only ${product.stock} available.`,
      );
      return;
    }
    addItem(product);
    if (lastAddedTimeout.current !== null) {
      window.clearTimeout(lastAddedTimeout.current);
    }
    setLastAddedId(productId);
    lastAddedTimeout.current = window.setTimeout(() => {
      lastAddedTimeout.current = null;
      setLastAddedId(null);
    }, 400);
  };

  return (
    <div className="flex h-[calc(100dvh-4rem)] flex-col overflow-hidden sm:h-[calc(100dvh-7rem)] sm:flex-row sm:gap-4">
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <div className="shrink-0 hidden sm:block">
          <PageHeader
            eyebrow="New sale"
            title="Point of sale"
            action={
              <label className="flex w-full items-center gap-2 rounded-full border border-white/20 bg-white/10 px-4 py-2.5 backdrop-blur-sm sm:w-auto sm:min-w-[240px]">
                <Search
                  size={16}
                  className="shrink-0 text-[var(--card-muted)]"
                />
                <input
                  ref={searchRef}
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setFocusedProductIndex(-1);
                  }}
                  onKeyDown={handleSearchKeyDown}
                  placeholder="Search products…"
                  className="w-full bg-transparent text-[var(--card)] outline-none placeholder:text-[var(--card-muted)]"
                  autoFocus
                />
                <kbd className="hidden shrink-0 items-center gap-0.5 rounded border border-white/20 px-1.5 py-0.5 text-[10px] font-medium text-[var(--card-muted)] sm:flex">
                  <Keyboard size={10} />K
                </kbd>
              </label>
            }
          />
        </div>

        <div className="shrink-0 mt-2">
          <div
            role="group"
            aria-label="Filter products by category"
            className="flex gap-3 overflow-x-auto px-1 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
            <button
              onClick={() => setSelectedCategoryKey(null)}
              aria-pressed={selectedCategoryKey === null}
              aria-label={`All (${products.length} products)`}
              className={`relative shrink-0 whitespace-nowrap rounded-full py-3 px-3 font-medium outline outline-1 transition-colors ${
                selectedCategoryKey === null
                  ? 'bg-[var(--band-bg)] text-white outline-[var(--band-bg)]'
                  : 'bg-[var(--card)] text-[var(--muted)] outline-[var(--border-strong)] hover:text-[var(--primary)] hover:outline-[var(--accent)]'
              }`}
            >
              All
              <span
                className={`ml-1.5 rounded-full tabular-nums ${
                  selectedCategoryKey === null
                    ? 'bg-black/15 text-white'
                    : 'bg-[var(--surface-muted)] text-[var(--muted)]'
                }`}
              >
                {products.length}
              </span>
            </button>
            {categoryOptions.map((category) => (
              <button
                key={category.id}
                onClick={() => setSelectedCategoryKey(category.id)}
                aria-pressed={selectedCategoryKey === category.id}
                aria-label={`${category.name} (${category.count} products)`}
                className={`relative shrink-0 rounded-full border whitespace-nowrap p-3 font-medium transition-colors ${
                  selectedCategoryKey === category.id
                    ? 'border-[var(--band-bg)] bg-[var(--band-bg)] text-white'
                    : 'border-[var(--border-strong)] bg-[var(--card)] text-[var(--muted)] hover:border-[var(--accent)] hover:text-[var(--primary)]'
                }`}
              >
                {category.name}
                <span
                  className={`ml-1.5 rounded-full tabular-nums ${
                    selectedCategoryKey === category.id
                      ? 'bg-black/15 text-white'
                      : 'bg-[var(--surface-muted)] text-[var(--muted)]'
                  }`}
                >
                  {category.count}
                </span>
              </button>
            ))}
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto pt-3 pr-1 pb-28 sm:pb-4">
          {isProductsLoading ? (
            <ProductGridSkeleton />
          ) : isProductsError ? (
            <div className="flex flex-col items-center justify-center rounded-[12px] border border-dashed border-[var(--status-danger)]/40 bg-[var(--card)] px-6 py-16 text-center">
              <TriangleAlert
                size={32}
                className="text-[var(--status-danger)]"
              />
              <p className="mt-3 font-medium">Unable to load sellable items</p>
              <p className="mt-1 max-w-xs text-[var(--muted)]">
                {productsError instanceof Error
                  ? productsError.message
                  : 'Please try again.'}
              </p>
              <div className="mt-4">
                <AppButton
                  variant="secondary"
                  onClick={() => void refetchProducts()}
                >
                  <RotateCcw size={14} />
                  Retry
                </AppButton>
              </div>
            </div>
          ) : availableProducts.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-[12px] border border-dashed border-[var(--border)] bg-[var(--card)] px-6 py-16 text-center">
              <Package size={32} className="text-[var(--muted)]" />
              <p className="mt-3 font-medium">No products found</p>
              <p className="mt-1 max-w-xs text-[var(--muted)]">
                Try a different search term or category filter.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3 md:grid-cols-2 lg:grid-cols-3 ">
              {availableProducts.map((product, productIndex) => {
                const inCartQty =
                  useCartStore
                    .getState()
                    .items.find((item) => item.id === product.id)?.quantity ??
                  0;

                return (
                  <ProductCard
                    key={product.id}
                    product={product}
                    inCartQty={inCartQty}
                    isHighlighted={lastAddedId === product.id}
                    buttonRef={(el) => {
                      productButtonRefs.current[productIndex] = el;
                    }}
                    onKeyDown={(e) => handleProductKeyDown(e, productIndex)}
                    onAdd={() => handleAddProduct(product.id)}
                    onDecrease={() =>
                      updateQty(product.id, Math.max(0, inCartQty - 1))
                    }
                  />
                );
              })}
            </div>
          )}
        </div>
      </div>

      <div className="hidden h-full min-h-0 w-[min(350px,42%)] shrink-0 sm:flex sm:flex-col">
        <CartPanel checkout={checkout} products={products} />
      </div>

      {/* Mobile cart drawer */}
      <CartDrawer checkout={checkout} products={products} />
      <CheckoutSuccessDialog checkout={checkout} />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Product card — shadcn Card, image as first child (largest highlight)
// ---------------------------------------------------------------------------

function ProductCard({
  product,
  inCartQty,
  isHighlighted,
  buttonRef,
  onKeyDown,
  onAdd,
  onDecrease,
}: {
  product: Product;
  inCartQty: number;
  isHighlighted: boolean;
  buttonRef: (el: HTMLButtonElement | null) => void;
  onKeyDown: (e: React.KeyboardEvent<HTMLButtonElement>) => void;
  onAdd: () => void;
  onDecrease: () => void;
}) {
  const isOutOfStock = product.stock <= 0;
  const hasImage = Boolean(product.imageUrl || product.imageFileId);

  return (
    <Card
      noPadding
      data-highlighted={isHighlighted}
      className={`relative h-full overflow-hidden transition-[scale] duration-200 ease-out motion-reduce:transition-none ${
        isHighlighted
          ? 'z-10 scale-[1.001]'
          : isOutOfStock
            ? 'opacity-60'
            : 'hover:z-10 hover:scale-[1.001]'
      }`}
    >
      {/* Image OR placeholder with cream background */}
      <div
        className={`relative aspect-video w-full overflow-hidden ${!hasImage ? 'bg-[var(--primary-foreground)]' : ''}`}
      >
        {hasImage ? (
          <ProductImage
            src={product.imageUrl ?? undefined}
            fileId={product.imageFileId}
            alt={product.name}
            className="h-full w-full object-cover brightness-90 dark:brightness-85"
          />
        ) : (
          // Placeholder icon for products without image
          <div className="flex h-full w-full items-center justify-center">
            <svg
              className="h-16 w-16 opacity-30"
              fill="currentColor"
              viewBox="0 0 24 24"
              style={{ color: 'var(--primary)' }}
            >
              <path d="M3 13h8V3H3v10zm0 8h8v-6H3v6zm10 0h8V11h-8v10zm0-18v6h8V3h-8z" />
            </svg>
          </div>
        )}
        {/* Price badge - hijau */}
        <span className="absolute right-2 top-2 rounded-full bg-[var(--card)] px-2.5 py-1 text-s font-bold text-[var(--primary)] shadow-sm">
          {formatRp(product.price)}
        </span>
      </div>

      <CardContent>
        {/* Product name - hijau */}
        <p className="truncate font-bold leading-snug text-[var(--primary)]">
          {product.name}
        </p>
        {product.description && (
          <p className="mt-0.5 min-h-8 line-clamp-2 text-xs leading-4 text-[var(--muted)]">
            {product.description}
          </p>
        )}
        {/* Category + Stock badges */}
        <div className="mt-2 flex items-center justify-between gap-1">
          {/* Category badge - hijau */}
          <span className="rounded-full bg-[var(--primary-foreground)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--primary)]">
            {product.category || 'Uncategorized'}
          </span>
          {/* Stock text */}
          <span
            className={`text-[11px] font-medium ${
              isOutOfStock
                ? 'text-[var(--status-danger)]'
                : 'text-[var(--muted)]'
            }`}
          >
            {isOutOfStock ? 'Out of stock' : `Stock ${product.stock}`}
          </span>
        </div>
      </CardContent>

      <CardFooter className="mt-auto border-t-0 bg-transparent p-0">
        {inCartQty > 0 ? (
          <div className="flex w-full items-center gap-1 rounded-b-xl border border-[var(--accent-strong)] bg-[var(--surface-accent)] p-1">
            <button
              ref={isOutOfStock ? buttonRef : undefined}
              type="button"
              aria-label={`Decrease ${product.name} quantity`}
              onClick={onDecrease}
              onKeyDown={onKeyDown}
              className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-[var(--card)] text-[var(--primary)] transition hover:bg-[var(--surface-muted)] focus-visible:outline-none focus-visible:ring-2 ] focus-visible:ring-offset-1"
            >
              <Minus size={14} aria-hidden="true" />
            </button>
            <span
              aria-live="polite"
              className="min-w-0 flex-1 text-center text-xs font-semibold tabular-nums text-[var(--primary)]"
            >
              {inCartQty} in order
            </span>
            <button
              ref={isOutOfStock ? undefined : buttonRef}
              type="button"
              disabled={isOutOfStock}
              aria-label={`Increase ${product.name} quantity`}
              onClick={onAdd}
              onKeyDown={onKeyDown}
              className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-[var(--primary)] text-[var(--primary-foreground)] transition hover:bg-[var(--accent-strong)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-1 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Plus size={14} aria-hidden="true" />
            </button>
          </div>
        ) : (
          <button
            ref={buttonRef}
            type="button"
            disabled={isOutOfStock}
            onClick={onAdd}
            onKeyDown={onKeyDown}
            className={`flex w-full items-center justify-center gap-1.5 rounded-b-xl py-2.5 font-bold transition active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40 ${
              isOutOfStock
                ? 'bg-[var(--surface-muted)] text-[var(--muted)]'
                : 'bg-[var(--primary)] text-[var(--primary-foreground)] hover:bg-[var(--accent-strong)]'
            }`}
          >
            {isOutOfStock ? (
              'Out of stock'
            ) : (
              <>
                <Plus size={14} aria-hidden="true" /> Add to cart
              </>
            )}
          </button>
        )}
      </CardFooter>
    </Card>
  );
}
