import { useEffect, useMemo, useState } from 'react';
import {
  Banknote,
  Check,
  CheckCircle2,
  ChevronRight,
  Clock3,
  CreditCard,
  Minus,
  Plus,
  Printer,
  QrCode,
  Receipt,
  RotateCcw,
  Search,
  ShoppingBag,
  Trash2,
  TriangleAlert,
  User,
} from 'lucide-react';
import {
  Drawer,
  DrawerContent,
  DrawerHeader,
  DrawerSwipeArea,
  DrawerTitle,
} from '@/components/ui/drawer';
import { useNavigate } from 'react-router';
import { toast } from 'sonner';
import { AppButton } from '../components/ui/app-button';
import { AppDialog } from '../components/ui/app-dialog';
import { Card } from '../components/ui/card';
import { Skeleton } from '../components/ui/skeleton';
import { useCartStore } from '../stores/cart-store';
import { formatRp } from '../lib/transaction-utils';
import { ApiError } from '../lib/api/index';
import {
  useCompleteTransactionMutation,
  useCreatePOSTransactionMutation,
  useTransactionsQuery,
} from '../lib/transaction/transaction-store';
import type {
  SalesInvoice,
  Transaction,
} from '../lib/transaction/transaction-types';
import type { Product } from '../types/inde';

const paymentSteps = ['Cart', 'Payment', 'Review'] as const;
type PaymentStep = 0 | 1 | 2;
type CartView = 'order' | 'pending';

const WALK_IN_CUSTOMER = 'Walk-in Customer';

export function showInsufficientStockToast(description: string) {
  toast.error('Insufficient Stock', {
    description,
    icon: <TriangleAlert size={17} className="text-[var(--status-danger)]" />,
  });
}

// ---------------------------------------------------------------------------
// Shared cart/checkout logic — used by both CartPanel and CartDrawer
// ---------------------------------------------------------------------------

type CheckoutProps = {
  products: Product[];
  storeId: string | undefined;
  settings: { invoicePrefix: string };
  navigate: ReturnType<typeof useNavigate>;
};

export function useCheckout({
  products,
  storeId,
  settings,
  navigate,
}: CheckoutProps) {
  const { items, subtotal, discount, total, removeItem, updateQty, clearCart } =
    useCartStore();
  const createTransactionMutation = useCreatePOSTransactionMutation();
  const pendingTransactionsQuery = useTransactionsQuery({ status: 'pending' });
  const completeTransactionMutation = useCompleteTransactionMutation();

  const [step, setStep] = useState<PaymentStep>(0);
  const [cartView, setCartView] = useState<CartView>('order');
  const [pendingSearch, setPendingSearch] = useState('');
  const [customer, setCustomer] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'cash' | 'qris'>('cash');
  const [cashReceived, setCashReceived] = useState('');
  const [completedOrder, setCompletedOrder] = useState<{
    transactionId: string;
    invoice: string;
    total: number;
    customer: string;
    paymentMethod: 'cash' | 'qris';
  } | null>(null);
  const [successDialogOpen, setSuccessDialogOpen] = useState(false);

  const cartQty = items.reduce((s, i) => s + i.quantity, 0);
  const cashReceivedNum = Number(cashReceived.replace(/\D/g, '')) || 0;
  const change =
    paymentMethod === 'cash' ? Math.max(0, cashReceivedNum - total) : 0;
  const cashSufficient = paymentMethod !== 'cash' || cashReceivedNum >= total;
  const canProceed = items.length > 0;

  const invoice =
    completedOrder?.invoice ??
    `${settings.invoicePrefix.toUpperCase()}-${Math.floor(1000 + Math.random() * 9000)}`;
  const pendingTransactions = useMemo(
    () =>
      (pendingTransactionsQuery.data ?? [])
        .filter((transaction) => transaction.status === 'pending')
        .sort((left, right) => right.recordedAt.localeCompare(left.recordedAt)),
    [pendingTransactionsQuery.data],
  );
  const filteredPendingTransactions = useMemo(() => {
    const query = pendingSearch.trim().toLowerCase();
    if (!query) return pendingTransactions;
    return pendingTransactions.filter((transaction) =>
      [
        transaction.id,
        transaction.invoice,
        transaction.customer,
        transaction.cashier,
        ...transaction.items.map((item) => item.name),
      ]
        .join(' ')
        .toLowerCase()
        .includes(query),
    );
  }, [pendingSearch, pendingTransactions]);

  const quickCashAmounts = useMemo(
    () => [
      ...new Set([
        total,
        Math.ceil(total / 10000) * 10000,
        Math.ceil(total / 50000) * 50000,
      ]),
    ],
    [total],
  );

  const handleIncQty = (id: string, currentQty: number) => {
    const product = products.find((p) => p.id === id);
    if (product && currentQty >= product.stock) {
      showInsufficientStockToast(
        `${product.name} has only ${product.stock} available.`,
      );
      return;
    }
    updateQty(id, currentQty + 1);
  };

  const handlePlaceOrder = async () => {
    if (!canProceed || !cashSufficient) return;
    if (!storeId) {
      toast.error('No active store selected', {
        description: 'Select a store before creating a POS transaction.',
        action: {
          label: 'Select store',
          onClick: () => void navigate('/select-store'),
        },
      });
      return;
    }
    let transaction: SalesInvoice;
    try {
      transaction = await createTransactionMutation.mutateAsync({
        paymentMethod,
        customer: customer || WALK_IN_CUSTOMER,
        items: items.map((item) => ({
          itemId: item.id,
          qty: item.quantity,
        })),
      });
    } catch (error) {
      if (
        error instanceof ApiError &&
        error.message.toLowerCase().includes('insufficient stock')
      ) {
        showInsufficientStockToast(
          'One or more items no longer have enough stock. Review your cart and try again.',
        );
      } else {
        toast.error('Unable to place order', {
          description:
            error instanceof Error ? error.message : 'Please try again.',
        });
      }
      return;
    }
    setCompletedOrder({
      transactionId: transaction.id,
      invoice: transaction.invoiceId,
      total,
      customer: customer || WALK_IN_CUSTOMER,
      paymentMethod,
    });
    clearCart();
    setStep(2);
    setSuccessDialogOpen(true);
  };

  const handleNewOrder = () => {
    setSuccessDialogOpen(false);
    setCompletedOrder(null);
    setStep(0);
    setCustomer('');
    setPaymentMethod('cash');
    setCashReceived('');
  };

  const handlePrintReceipt = () => {
    if (!completedOrder) return;
    navigate(
      `/transactions/print/${encodeURIComponent(completedOrder.transactionId)}`,
    );
  };

  const handleCompletePendingTransaction = async (transaction: Transaction) => {
    try {
      await completeTransactionMutation.mutateAsync(transaction.id);
      toast.success('Transaction completed', {
        description: `${transaction.invoice} is now complete.`,
      });
    } catch (error) {
      toast.error('Failed to complete transaction', {
        description:
          error instanceof Error ? error.message : 'Please try again.',
      });
    }
  };

  const handlePrintPendingReceipt = (transaction: Transaction) => {
    navigate(`/transactions/print/${encodeURIComponent(transaction.id)}`);
  };

  const handleContinue = () => {
    if (step === 0 && canProceed) setStep(1);
    else if (step === 1 && cashSufficient) setStep(2);
  };

  return {
    items,
    subtotal,
    discount,
    total,
    cartQty,
    removeItem,
    updateQty,
    clearCart,
    step,
    setStep,
    cartView,
    setCartView,
    pendingSearch,
    setPendingSearch,
    pendingTransactions,
    filteredPendingTransactions,
    pendingTransactionsLoading: pendingTransactionsQuery.isLoading,
    pendingTransactionsError: pendingTransactionsQuery.error,
    refetchPendingTransactions: pendingTransactionsQuery.refetch,
    isCompletingPendingTransaction: completeTransactionMutation.isPending,
    handleCompletePendingTransaction,
    handlePrintPendingReceipt,
    customer,
    setCustomer,
    paymentMethod,
    setPaymentMethod,
    cashReceived,
    setCashReceived,
    cashReceivedNum,
    change,
    cashSufficient,
    canProceed,
    invoice,
    quickCashAmounts,
    completedOrder,
    successDialogOpen,
    setSuccessDialogOpen,
    handlePrintReceipt,
    handleIncQty,
    handlePlaceOrder,
    handleNewOrder,
    handleContinue,
    isPending: createTransactionMutation.isPending,
  };
}

export type CheckoutState = ReturnType<typeof useCheckout>;

type CartViewProps = {
  checkout: CheckoutState;
  products: Product[];
};

// ---------------------------------------------------------------------------
// Cart content — shared JSX between panel and drawer
// ---------------------------------------------------------------------------

function CartContent({
  checkout,
  products,
  isDesktop = false,
}: {
  checkout: CheckoutState;
  products: Product[];
  isDesktop?: boolean;
}) {
  const {
    items,
    subtotal,
    discount,
    total,
    removeItem,
    updateQty,
    clearCart,
    step,
    setStep,
    cartView,
    setCartView,
    pendingTransactions,
    filteredPendingTransactions,
    pendingSearch,
    setPendingSearch,
    pendingTransactionsLoading,
    pendingTransactionsError,
    refetchPendingTransactions,
    isCompletingPendingTransaction,
    handleCompletePendingTransaction,
    handlePrintPendingReceipt,
    customer,
    setCustomer,
    paymentMethod,
    setPaymentMethod,
    cashReceived,
    setCashReceived,
    cashReceivedNum,
    change,
    cashSufficient,
    canProceed,
    invoice,
    quickCashAmounts,
    completedOrder,
    handleIncQty,
    handlePlaceOrder,
    handleNewOrder,
    handleContinue,
    isPending,
  } = checkout;

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div
        className={`shrink-0 border-b border-[var(--border)] bg-[var(--card)] ${
          isDesktop ? 'px-4 py-3' : 'px-3 py-2'
        }`}
      >
        {isDesktop && (
          <div
            role="group"
            aria-label="POS views"
            className="grid grid-cols-2 gap-1 rounded-xl bg-[var(--surface-muted)] p-1"
          >
            <button
              type="button"
              aria-pressed={cartView === 'order'}
              onClick={() => setCartView('order')}
              className={`flex min-h-9 items-center justify-center gap-2 rounded-lg px-2 font-medium transition ${
                cartView === 'order'
                  ? 'bg-[var(--card)] text-[var(--primary)] shadow-sm'
                  : 'text-[var(--muted)] hover:text-[var(--primary)]'
              }`}
            >
              <ShoppingBag size={15} aria-hidden="true" />
              <span>Current order</span>
              <span className="rounded-md bg-[var(--surface-muted)] px-1.5 py-0.5 text-[11px] tabular-nums">
                {checkout.cartQty}
              </span>
            </button>
            <button
              type="button"
              aria-pressed={cartView === 'pending'}
              onClick={() => setCartView('pending')}
              className={`flex min-h-9 items-center justify-center gap-2 rounded-lg px-2 font-medium transition ${
                cartView === 'pending'
                  ? 'bg-[var(--card)] text-[var(--primary)] shadow-sm'
                  : 'text-[var(--muted)] hover:text-[var(--primary)]'
              }`}
            >
              <Clock3 size={15} aria-hidden="true" />
              <span>Pending</span>
              <span className="rounded-md bg-[var(--accent)]/10 px-1.5 py-0.5 text-[11px] tabular-nums text-[var(--accent)]">
                {pendingTransactions.length}
              </span>
            </button>
          </div>
        )}
        {cartView === 'order' && (
          <div className={`${isDesktop ? 'mt-4' : 'mt-2'} flex gap-1`}>
            {paymentSteps.map((label, index) => {
              const isActive = step === index;
              const isDone =
                step > index || (index === 2 && Boolean(completedOrder));
              return (
                <div
                  key={label}
                  className="flex flex-1 flex-col items-center gap-1.5"
                >
                  <div
                    className={`flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold transition ${
                      isDone || isActive
                        ? 'bg-[var(--primary)] text-white'
                        : 'bg-[var(--border)] text-[var(--muted)]'
                    }`}
                  >
                    {isDone ? <CheckCircle2 size={14} /> : index + 1}
                  </div>
                  <span
                    className={`text-[11px] font-medium ${
                      isActive ? 'text-[var(--primary)]' : 'text-[var(--muted)]'
                    }`}
                  >
                    {label}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Scrollable body */}
      <div
        className={`min-h-0 flex-1 p-4 ${
          cartView === 'pending'
            ? 'overflow-y-auto'
            : step === 0 && !completedOrder
              ? 'overflow-hidden'
              : 'overflow-y-auto'
        }`}
      >
        {cartView === 'pending' ? (
          <PendingTransactionsPanel
            transactions={pendingTransactions}
            filteredTransactions={filteredPendingTransactions}
            search={pendingSearch}
            onSearchChange={setPendingSearch}
            isLoading={pendingTransactionsLoading}
            error={pendingTransactionsError}
            onRetry={() => void refetchPendingTransactions()}
            isCompleting={isCompletingPendingTransaction}
            onComplete={handleCompletePendingTransaction}
            onPrint={handlePrintPendingReceipt}
          />
        ) : completedOrder && step === 2 ? (
          <div className="flex flex-col items-center py-6 text-center">
            <div className="flex h-16 w-16 items-center justify-center rounded-full bg-[var(--surface-accent)] text-[var(--accent-strong)]">
              <CheckCircle2 size={32} />
            </div>
            <h2 className="mt-4 text-lg font-semibold">Payment successful</h2>
            <p className="mt-1 text-[var(--muted)]">
              Invoice {completedOrder.invoice} generated.
            </p>
            <div className="mt-6 w-full rounded-[12px] bg-[var(--surface-muted)] p-4 text-left text-sm">
              <Row label="Customer" value={completedOrder.customer} />
              <Row
                label="Payment"
                value={
                  completedOrder.paymentMethod === 'cash' ? 'Cash' : 'QRIS'
                }
                className="mt-2"
              />
              <div className="mt-2 flex justify-between border-t border-[var(--border)] pt-2">
                <span className="font-semibold">Total paid</span>
                <span className="font-semibold text-[var(--accent)]">
                  {formatRp(completedOrder.total)}
                </span>
              </div>
            </div>
          </div>
        ) : step === 0 ? (
          items.length === 0 ? (
            <div className="flex flex-col items-center py-12 text-center">
              <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-[var(--surface-muted)] text-[var(--muted)]">
                <ShoppingBag size={32} />
              </div>
              <p className="font-semibold">Your cart is empty</p>
              <p className="mt-1.5 max-w-[220px] text-[var(--muted)]">
                Tap any product to add it to this order.
              </p>
            </div>
          ) : (
            <ul className="max-h-full space-y-2 overflow-y-auto">
              {items.map((item) => (
                <li
                  key={item.id}
                  className="rounded-xl border border-[var(--border)] bg-[var(--surface-muted)]/50 p-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate font-medium">{item.name}</p>
                      <p className="text-xs text-[var(--muted)]">
                        {formatRp(item.price)} each
                      </p>
                    </div>
                    <button
                      onClick={() => removeItem(item.id)}
                      className="shrink-0 rounded-full p-1.5 text-[var(--muted)] transition hover:text-[var(--status-danger)]"
                      aria-label={`Remove ${item.name}`}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                  <div className="mt-2.5 flex items-center justify-between">
                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={() =>
                          updateQty(item.id, Math.max(0, item.quantity - 1))
                        }
                        className="flex h-8 w-8 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--card)] transition active:scale-95"
                        aria-label="Decrease"
                      >
                        <Minus size={14} />
                      </button>
                      <span className="min-w-[2rem] text-center font-semibold">
                        {item.quantity}
                      </span>
                      <button
                        onClick={() => handleIncQty(item.id, item.quantity)}
                        disabled={
                          products.find((p) => p.id === item.id)?.stock ===
                          item.quantity
                        }
                        className="flex h-8 w-8 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--card)] transition active:scale-95 disabled:cursor-not-allowed disabled:opacity-40"
                        aria-label="Increase"
                      >
                        <Plus size={14} />
                      </button>
                    </div>
                    <p className="font-semibold">
                      {formatRp(item.price * item.quantity)}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          )
        ) : step === 1 ? (
          <div className="space-y-4">
            <div>
              <label className="mb-1.5 flex items-center gap-1.5 font-medium text-[var(--muted)]">
                <User size={14} /> Customer name{' '}
                <span className="text-xs font-normal">(optional)</span>
              </label>
              <input
                value={customer}
                onChange={(e) => setCustomer(e.target.value)}
                placeholder="Walk-in customer"
                className="w-full rounded-[12px] border border-[var(--border)] bg-[var(--surface-muted)] px-4 py-3 outline-none transition focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent)]/15"
              />
            </div>
            <div>
              <p className="mb-2 font-medium text-[var(--muted)]">
                Payment method
              </p>
              <div className={`grid grid-cols-2 gap-2`}>
                {(['cash', 'qris'] as const).map((method) => (
                  <button
                    key={method}
                    onClick={() => setPaymentMethod(method)}
                    className={`rounded-[12px] border p-3 text-left transition active:scale-[0.98] ${paymentMethod === method ? 'border-[var(--accent-strong)] bg-[var(--surface-accent)]' : 'border-[var(--border)] bg-[var(--surface-muted)]/50 hover:border-[var(--accent)]/30'}`}
                  >
                    {method === 'cash' ? (
                      <CreditCard
                        size={18}
                        className={
                          paymentMethod === 'cash'
                            ? 'text-[var(--accent-strong)]'
                            : 'text-[var(--muted)]'
                        }
                      />
                    ) : (
                      <QrCode
                        size={18}
                        className={
                          paymentMethod === 'qris'
                            ? 'text-[var(--accent-strong)]'
                            : 'text-[var(--muted)]'
                        }
                      />
                    )}
                    <p className="mt-2 font-semibold capitalize">{method}</p>
                    <p className="text-xs text-[var(--muted)]">
                      {method === 'cash' ? 'Pay at counter' : 'Scan to pay'}
                    </p>
                  </button>
                ))}
              </div>
            </div>
            {paymentMethod === 'cash' && (
              <div className="space-y-3 rounded-[12px] border border-[var(--border)] bg-[var(--surface-muted)]/50 p-4">
                <label className="flex items-center gap-1.5 font-medium text-[var(--muted)]">
                  <Banknote size={14} /> Cash received
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  value={cashReceived}
                  onChange={(e) =>
                    setCashReceived(e.target.value.replace(/\D/g, ''))
                  }
                  placeholder="0"
                  className="w-full rounded-[12px] border border-[var(--border)] bg-[var(--card)] px-4 py-3 text-lg font-semibold outline-none transition focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent)]/15"
                />
                <div className="flex flex-wrap gap-2">
                  {quickCashAmounts.map((amount) => (
                    <button
                      key={amount}
                      onClick={() => setCashReceived(String(amount))}
                      className="rounded-full border border-[var(--border)] bg-[var(--card)] px-3 py-1 text-xs font-medium transition hover:border-[var(--accent)]/40 active:scale-95"
                    >
                      {formatRp(amount)}
                    </button>
                  ))}
                </div>
                {cashReceivedNum > 0 && (
                  <div
                    className={`flex items-center justify-between rounded-[12px] px-3 py-2 ${cashSufficient ? 'bg-[var(--surface-accent)] text-[var(--accent)]' : 'bg-[var(--status-danger)]/10 text-[var(--status-danger)]'}`}
                  >
                    <span>
                      {cashSufficient ? 'Change' : 'Insufficient cash'}
                    </span>
                    <span className="font-semibold">
                      {cashSufficient
                        ? formatRp(change)
                        : formatRp(total - cashReceivedNum)}
                    </span>
                  </div>
                )}
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-3">
            <div className="rounded-[12px] bg-[var(--surface-muted)] p-4 text-sm">
              <div className="flex items-center gap-2 text-[var(--muted)]">
                <Receipt size={14} />
                <span>Order summary</span>
              </div>
              <div className="mt-3 space-y-2">
                <Row label="Invoice" value={invoice} />
                <Row label="Customer" value={customer || 'Walk-in'} />
                <Row
                  label="Payment"
                  value={paymentMethod === 'cash' ? 'Cash' : 'QRIS'}
                />
                {paymentMethod === 'cash' && cashReceivedNum > 0 && (
                  <>
                    <Row
                      label="Cash received"
                      value={formatRp(cashReceivedNum)}
                    />
                    <Row label="Change" value={formatRp(change)} />
                  </>
                )}
              </div>
            </div>
            <ul className="space-y-2">
              {items.map((item) => (
                <li
                  key={item.id}
                  className="flex items-center justify-between rounded-[12px] border border-[var(--border)] px-3 py-2.5 text-sm"
                >
                  <div>
                    <p className="font-medium">{item.name}</p>
                    <p className="text-xs text-[var(--muted)]">
                      × {item.quantity}
                    </p>
                  </div>
                  <span className="font-semibold">
                    {formatRp(item.price * item.quantity)}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      {cartView === 'order' && (
        <div className="shrink-0 border-t border-[var(--border)] p-4">
          {/* Totals */}
          <div className="space-y-1 text-sm">
            <div className="flex justify-between text-[var(--muted)]">
              <span>Subtotal</span>
              <span>{formatRp(subtotal)}</span>
            </div>
            {discount > 0 && (
              <div className="flex justify-between text-[var(--status-success)]">
                <span>Discount (10%)</span>
                <span>− {formatRp(discount)}</span>
              </div>
            )}
          </div>
          {/* Total row and full-width action */}
          <div className="mt-2 flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">
              <span className="font-semibold text-[var(--accent)]">Total</span>
              {step > 0 && !completedOrder && (
                <button
                  onClick={() => setStep((step - 1) as PaymentStep)}
                  className="min-h-8 rounded-full border border-[var(--border)] px-2.5 text-xs font-medium text-[var(--primary)] transition hover:bg-[var(--surface-muted)]"
                >
                  Back
                </button>
              )}
              {step === 0 && items.length > 0 && (
                <button
                  onClick={clearCart}
                  className="min-h-8 rounded-full border border-[var(--border)] px-2.5 text-xs font-medium text-[var(--muted)] transition hover:bg-[var(--surface-muted)] hover:text-[var(--primary)]"
                >
                  Clear
                </button>
              )}
            </div>
            <span className="whitespace-nowrap text-lg font-bold tracking-tight text-[var(--accent)]">
              {formatRp(total)}
            </span>
          </div>
          <div className="mt-2">
            {completedOrder && step === 2 ? (
              <button
                onClick={handleNewOrder}
                className="flex w-full items-center justify-center gap-2 rounded-full bg-[var(--accent-strong)] px-4 py-2.5 font-semibold text-white transition active:scale-95"
              >
                <RotateCcw size={14} /> New order
              </button>
            ) : step < 2 ? (
              <button
                disabled={
                  (step === 0 && !canProceed) || (step === 1 && !cashSufficient)
                }
                onClick={handleContinue}
                className="flex w-full items-center justify-center gap-1 rounded-full bg-[var(--primary)] px-4 py-2.5 font-semibold text-white transition active:scale-95 disabled:cursor-not-allowed disabled:opacity-40"
              >
                {step === 0 ? 'Continue to payment' : 'Review order'}
                <ChevronRight size={16} />
              </button>
            ) : (
              <button
                disabled={isPending}
                onClick={() => void handlePlaceOrder()}
                className="flex w-full items-center justify-center gap-1 rounded-full bg-[var(--accent-strong)] px-4 py-2.5 font-semibold text-white transition active:scale-95 disabled:cursor-not-allowed disabled:opacity-40"
              >
                {isPending ? 'Placing…' : 'Place order'}
              </button>
            )}
          </div>
          {step === 1 && !cashSufficient && cashReceivedNum > 0 && (
            <p className="mt-2 text-center text-xs text-[var(--status-danger)]">
              Cash received must be at least {formatRp(total)}
            </p>
          )}
          {step === 0 && !canProceed && (
            <p className="mt-2 text-center text-xs text-[var(--muted)]">
              Add at least one product to continue
            </p>
          )}
        </div>
      )}
    </div>
  );
}

function PendingTransactionsPanel({
  transactions,
  filteredTransactions,
  search,
  onSearchChange,
  isLoading,
  error,
  onRetry,
  isCompleting,
  onComplete,
  onPrint,
}: {
  transactions: Transaction[];
  filteredTransactions: Transaction[];
  search: string;
  onSearchChange: (value: string) => void;
  isLoading: boolean;
  error: Error | null;
  onRetry: () => void;
  isCompleting: boolean;
  onComplete: (transaction: Transaction) => void;
  onPrint: (transaction: Transaction) => void;
}) {
  return (
    <div className="flex min-h-full flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-lg font-semibold text-[var(--primary)]">
          Daftar Transaksi Pending
        </h2>
        <span className="shrink-0 text-xs text-[var(--muted)]">
          {transactions.length} aktif
        </span>
      </div>

      <label className="flex h-10 shrink-0 items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--card)] px-3 focus-within:border-[var(--accent)] focus-within:ring-2 focus-within:ring-[var(--accent)]/15">
        <Search
          size={15}
          aria-hidden="true"
          className="shrink-0 text-[var(--muted)]"
        />
        <span className="sr-only">Cari transaksi pending</span>
        <input
          type="search"
          value={search}
          onChange={(event) => onSearchChange(event.target.value)}
          placeholder="Cari nama, kode token, item, atau ID..."
          className="min-w-0 flex-1 bg-transparent outline-none placeholder:text-[var(--muted)]"
        />
      </label>

      {isLoading ? (
        <div className="space-y-3" aria-label="Memuat transaksi pending">
          {[0, 1].map((row) => (
            <div
              key={row}
              className="rounded-xl border border-[var(--border)] p-3"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-2">
                  <Skeleton className="h-3 w-24" />
                  <Skeleton className="h-4 w-32" />
                  <Skeleton className="h-3 w-20" />
                </div>
                <Skeleton className="h-6 w-16 rounded-full" />
              </div>
              <Skeleton className="mt-4 h-3 w-full" />
              <Skeleton className="mt-2 h-3 w-3/4" />
              <div className="mt-4 flex justify-between border-t border-[var(--border)] pt-3">
                <Skeleton className="h-5 w-20" />
                <Skeleton className="h-8 w-32 rounded-lg" />
              </div>
            </div>
          ))}
        </div>
      ) : error ? (
        <div
          role="alert"
          className="rounded-xl border border-[var(--status-danger)]/30 bg-[var(--status-danger)]/5 p-4 text-sm"
        >
          <p className="font-medium text-[var(--status-danger)]">
            Gagal memuat transaksi pending
          </p>
          <p className="mt-1 text-[var(--muted)]">{error.message}</p>
          <button
            type="button"
            onClick={onRetry}
            className="mt-3 rounded-lg border border-[var(--border)] px-3 py-1.5 font-medium text-[var(--primary)] hover:bg-[var(--surface-muted)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
          >
            Coba lagi
          </button>
        </div>
      ) : filteredTransactions.length === 0 ? (
        <p className="rounded-xl border border-dashed border-[var(--border)] px-4 py-8 text-center text-[var(--muted)]">
          {search.trim()
            ? 'Tidak ada transaksi yang cocok.'
            : 'Belum ada transaksi pending.'}
        </p>
      ) : (
        <ul className="space-y-3">
          {filteredTransactions.map((transaction) => (
            <li
              key={transaction.id}
              className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-3"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold tracking-wide text-[var(--accent)]">
                    {transaction.invoice}
                  </p>
                  <p className="mt-1 truncate font-medium text-[var(--primary)]">
                    {transaction.customer}
                  </p>
                  <p className="mt-0.5 text-xs text-[var(--muted)]">
                    {transaction.date}
                  </p>
                </div>
                <span className="shrink-0 rounded-md border border-[var(--status-pending)]/30 bg-[var(--status-pending)]/10 px-2 py-1 text-[11px] font-medium text-[var(--primary)]">
                  Diproses
                </span>
              </div>

              {transaction.items.length > 0 ? (
                <ul className="mt-3 space-y-2 border-t border-[var(--border)] pt-2.5">
                  {transaction.items.map((item) => (
                    <li
                      key={item.id}
                      className="flex items-start justify-between gap-3 text-xs "
                    >
                      <span className="min-w-0 text-[var(--primary)]">
                        <span className="font-bold">{item.qty}x</span>{' '}
                        {item.name}
                      </span>
                      <span className="shrink-0 font-bold tabular-nums text-[var(--muted)]">
                        {formatRp(item.total)}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-3 border-t border-[var(--border)] pt-2.5 text-xs text-[var(--muted)]">
                  Detail item tidak tersedia.
                </p>
              )}

              <div className="mt-3 flex items-center justify-between gap-2 border-t border-[var(--border)] pt-3">
                <span className="truncate font-bold text-lg text-[var(--primary)]">
                  {formatRp(transaction.total)}
                </span>
                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => onPrint(transaction)}
                    className="inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg border border-[var(--border)] px-2.5 text-xs font-medium text-[var(--primary)] transition hover:bg-[var(--surface-muted)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
                  >
                    <Printer size={14} aria-hidden="true" />
                    Cetak
                  </button>
                  <button
                    type="button"
                    onClick={() => onComplete(transaction)}
                    disabled={isCompleting}
                    className="inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg bg-[var(--accent-strong)] px-2.5 text-xs font-semibold text-white transition hover:brightness-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <Check size={14} aria-hidden="true" />
                    {isCompleting ? 'Menyelesaikan…' : 'Selesai'}
                  </button>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Desktop cart panel — fixed to right side, doesn't scroll with products
// ---------------------------------------------------------------------------

export function CartPanel({ checkout, products }: CartViewProps) {
  return (
    <Card
      noPadding
      data-testid="cart-panel"
      className="flex h-full flex-col overflow-hidden rounded-none"
    >
      <CartContent checkout={checkout} products={products} isDesktop />
    </Card>
  );
}

// ---------------------------------------------------------------------------
// Mobile cart drawer — exposes both the current order and pending transactions
// ---------------------------------------------------------------------------

export function CartDrawer({ checkout, products }: CartViewProps) {
  const [open, setOpen] = useState(false);
  const {
    cartQty,
    cartView,
    setCartView,
    pendingTransactions,
    pendingTransactionsLoading,
    pendingTransactionsError,
  } = checkout;

  useEffect(() => {
    if (cartQty === 0) setOpen(false);
  }, [cartQty]);

  useEffect(() => {
    const desktopQuery = window.matchMedia('(min-width: 640px)');
    const closeOnDesktop = (event: MediaQueryListEvent) => {
      if (event.matches) setOpen(false);
    };

    desktopQuery.addEventListener('change', closeOnDesktop);
    return () => desktopQuery.removeEventListener('change', closeOnDesktop);
  }, []);

  if (
    cartQty === 0 &&
    !checkout.completedOrder &&
    pendingTransactions.length === 0 &&
    !pendingTransactionsLoading &&
    !pendingTransactionsError
  ) {
    return null;
  }

  const handleCurrentOrderClick = () => {
    if (cartView !== 'order') {
      setCartView('order');
      setOpen(true);
      return;
    }
    setOpen((value) => !value);
  };

  const renderTabs = (compact: boolean) => (
    <div
      role="group"
      aria-label="POS views"
      className={`grid w-full bg-[var(--surface-muted)] shrink-0 items-center gap-2 ${
        compact
          ? 'grid-cols-[1.6fr_1fr] border-t border-[var(--border)] bg-[var(--surface-muted)] px-3 py-2'
          : 'grid-cols-2 bg-[var(--card)] px-4 pt-1 pb-2'
      }`}
    >
      <button
        type="button"
        aria-expanded={open}
        aria-label={`Current order, ${cartQty} ${cartQty === 1 ? 'item' : 'items'}, ${formatRp(checkout.total)}`}
        onClick={handleCurrentOrderClick}
        className={`flex min-h-11 min-w-0 items-center justify-center gap-2 rounded-xl px-3 text-left font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] ${
          compact
            ? 'bg-[var(--band-bg)] text-white shadow-sm'
            : cartView === 'order'
              ? 'bg-[var(--card)] text-[var(--primary)] shadow-sm'
              : 'text-[var(--muted)] hover:text-[var(--primary)]'
        }`}
      >
        <ShoppingBag size={16} className="shrink-0" aria-hidden="true" />
        <span className="min-w-0 truncate">Current order</span>
        {cartQty > 0 && (
          <span
            className={`shrink-0 rounded-md px-1.5 py-0.5 text-[11px] font-semibold tabular-nums ${
              compact
                ? 'bg-white/15 text-white'
                : 'bg-[var(--surface-muted)] text-[var(--primary)]'
            }`}
          >
            {cartQty}
          </span>
        )}
      </button>
      <button
        type="button"
        aria-pressed={cartView === 'pending'}
        onClick={() => {
          setCartView('pending');
          setOpen(true);
        }}
        className={`flex min-h-11 min-w-0 items-center justify-center gap-1.5 rounded-xl border px-2.5 font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] ${
          compact
            ? 'border-[var(--border)] bg-[var(--surface-muted)] text-[var(--primary)]'
            : cartView === 'pending'
              ? 'border-transparent bg-[var(--card)] text-[var(--primary)] shadow-sm'
              : 'border-transparent text-[var(--muted)] hover:text-[var(--primary)]'
        }`}
      >
        <Clock3
          size={15}
          aria-hidden="true"
          className={
            compact
              ? 'text-[var(--status-pending)]'
              : cartView === 'pending'
                ? 'text-[var(--accent)]'
                : 'text-[var(--muted)]'
          }
        />
        <span className="truncate">Pending</span>
        <span
          className={`shrink-0 rounded-md px-1.5 py-0.5 text-[11px] font-semibold tabular-nums ${
            compact
              ? 'bg-[var(--status-pending)]/20 text-[var(--primary)]'
              : 'bg-[var(--status-pending)]/15 text-[var(--primary)]'
          }`}
        >
          {pendingTransactions.length}
        </span>
      </button>
    </div>
  );

  return (
    <Drawer
      open={open}
      onOpenChange={setOpen}
      showSwipeHandle
      swipeDirection="down"
    >
      {!open && (
        <>
          <div
            data-testid="cart-drawer-collapsed-bar"
            className="fixed inset-x-0 bottom-0 z-50 sm:hidden"
          >
            <div className="flex h-3 items-center justify-center">
              <span
                aria-hidden="true"
                className="h-1 w-10 rounded-full bg-[var(--border-strong)]"
              />
            </div>
            {renderTabs(true)}
          </div>
          <DrawerSwipeArea
            data-testid="cart-drawer-swipe-area"
            className="fixed inset-x-0 bottom-[3.75rem] z-50 h-3 sm:hidden"
          />
        </>
      )}
      <DrawerContent
        data-testid="current-order-drawer"
        initialFocus={false}
        className="h-[calc(90dvh-1rem)]  w-full overflow-hidden rounded-t-[24px] border border-b-0 border-[var(--border)] bg-[var(--card)] p-0 shadow-[0_-8px_32px_rgba(0,0,0,0.12)]"
      >
        <DrawerHeader className="sr-only">
          <DrawerTitle>
            {cartView === 'pending' ? 'Pending transactions' : 'Current order'}
          </DrawerTitle>
        </DrawerHeader>
        <div className="flex h-full min-h-0 flex-col">
          {renderTabs(false)}
          <div
            data-testid="current-order-content"
            className="flex min-h-0 flex-1 flex-col overflow-hidden"
          >
            <CartContent checkout={checkout} products={products} />
          </div>
        </div>
      </DrawerContent>
    </Drawer>
  );
}

export function CheckoutSuccessDialog({
  checkout,
}: {
  checkout: CheckoutState;
}) {
  const {
    completedOrder,
    successDialogOpen,
    setSuccessDialogOpen,
    handleNewOrder,
    handlePrintReceipt,
  } = checkout;

  return (
    <AppDialog
      open={successDialogOpen && Boolean(completedOrder)}
      onClose={() => setSuccessDialogOpen(false)}
      title="Transaction successful"
      description={
        completedOrder
          ? `Invoice ${completedOrder.invoice} has been placed.`
          : undefined
      }
      size="sm"
    >
      {completedOrder && (
        <div className="flex flex-col gap-5">
          <div className="flex items-start gap-3 rounded-xl bg-[var(--surface-accent)] p-3.5">
            <CheckCircle2
              size={20}
              className="mt-0.5 shrink-0 text-[var(--status-success)]"
              aria-hidden="true"
            />
            <p className="leading-5 text-[var(--muted)]">
              Payment received. You can print the receipt now or start a new
              order.
            </p>
          </div>
          <div className="space-y-2 rounded-[12px] bg-[var(--surface-muted)] p-4 text-sm">
            <Row label="Customer" value={completedOrder.customer} />
            <Row
              label="Payment"
              value={completedOrder.paymentMethod === 'cash' ? 'Cash' : 'QRIS'}
            />
            <Row label="Invoice" value={completedOrder.invoice} />
            <div className="flex justify-between border-t border-[var(--border)] pt-2 font-semibold">
              <span>Total paid</span>
              <span className="text-[var(--accent)]">
                {formatRp(completedOrder.total)}
              </span>
            </div>
          </div>
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <AppButton variant="secondary" onClick={handleNewOrder}>
              <RotateCcw size={14} />
              New order
            </AppButton>
            <AppButton onClick={handlePrintReceipt}>
              <Printer size={15} />
              Print receipt
            </AppButton>
          </div>
        </div>
      )}
    </AppDialog>
  );
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function Row({
  label,
  value,
  className = '',
}: {
  label: string;
  value: string;
  className?: string;
}) {
  return (
    <div className={`flex justify-between ${className}`}>
      <span className="text-[var(--muted)]">{label}</span>
      <span className="font-medium">{value}</span>
    </div>
  );
}
