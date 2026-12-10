import { AppShell } from '@/components/layout/app-shell';
import {
  getAuthenticatedHomePath,
  useAuthStore,
  useMeQuery,
} from '@/lib/auth/auth-store';
import { lazy, Suspense, useEffect, type FC, type ReactNode } from 'react';
import { Navigate, Route, Routes, useSearchParams } from 'react-router';

const ForgotPasswordPage = lazy(() => import('@/pages/forgot-password'));
const Login = lazy(() => import('@/pages/Login'));
const SignupPage = lazy(() => import('@/pages/signup'));
const CreateStorePage = lazy(() => import('@/pages/create-store'));
const PosPage = lazy(() => import('@/pages/pos'));
const ProductsPage = lazy(() => import('@/pages/items/items-page'));
const SelectStorePage = lazy(() => import('@/pages/select-store'));
const SettingsPage = lazy(() => import('@/pages/setting'));

const TransactionPrintPage = lazy(
  () => import('@/pages/transactions/transaction-print'),
);
const TransactionsPage = lazy(
  () => import('@/pages/transactions/transactions-page'),
);
const UsersPage = lazy(() => import('@/pages/users/users-page'));
const StockLedgerPage = lazy(() => import('@/pages/stock-ledger/stock-ledger'));
const StockAdjustmentPage = lazy(() => import('@/pages/stock-adjustment'));
const ItemCategoriesPage = lazy(() => import('@/pages/item-categories'));
const CashierSessionsPage = lazy(() => import('@/pages/cashier-sessions'));
const StorefrontPage = lazy(() => import('@/pages/storefront'));
const Home = lazy(() => import('@/pages/dashboard'));

function PageBoundary({ children }: { children: ReactNode }) {
  return (
    <Suspense
      fallback={
        <div role="status" className="p-6 text-sm text-[var(--muted)]">
          Loading page…
        </div>
      }
    >
      {children}
    </Suspense>
  );
}

// ── Guards ────────────────────────────────────────────────────────────────────

/**
 * Verifies the session on first mount.
 * Redirects to /login if unauthenticated.
 */
function RequireAuth({
  children,
  requireStore = false,
}: {
  children: ReactNode;
  requireStore?: boolean;
}) {
  const { data: currentUser, isLoading, isError } = useMeQuery();
  const setUser = useAuthStore((s) => s.setUser);

  useEffect(() => {
    setUser(currentUser ?? null);
  }, [currentUser, setUser]);

  if (isLoading) return null;
  if (isError || !currentUser) return <Navigate to="/login" replace />;
  if (requireStore && !currentUser.store) {
    return <Navigate to="/select-store" replace />;
  }
  return <>{children}</>;
}

function AuthenticatedHome() {
  const { data: currentUser } = useMeQuery();

  if (!currentUser) return null;

  const homePath = getAuthenticatedHomePath(currentUser);
  if (homePath !== '/') return <Navigate to={homePath} replace />;

  return (
    <PageBoundary>
      <Home />
    </PageBoundary>
  );
}

function AdminStorefrontRoute() {
  const { data: currentUser } = useMeQuery();

  if (!currentUser) return null;
  if (currentUser.store?.role !== 'admin') {
    return <Navigate to={getAuthenticatedHomePath(currentUser)} replace />;
  }

  return (
    <PageBoundary>
      <StorefrontPage />
    </PageBoundary>
  );
}

function StorefrontRoute() {
  const [searchParams] = useSearchParams();

  if (searchParams.get('token')?.trim()) {
    return (
      <PageBoundary>
        <StorefrontPage />
      </PageBoundary>
    );
  }

  return (
    <RequireAuth requireStore>
      <AdminStorefrontRoute />
    </RequireAuth>
  );
}

export const RoutesIndex: FC = () => {
  return (
    <Routes>
      {/* Public — no shell */}
      <Route
        path="/login"
        element={
          <PageBoundary>
            <Login />
          </PageBoundary>
        }
      />
      <Route
        path="/forgot-password"
        element={
          <PageBoundary>
            <ForgotPasswordPage />
          </PageBoundary>
        }
      />
      <Route
        path="/auth/signup"
        element={
          <PageBoundary>
            <SignupPage />
          </PageBoundary>
        }
      />

      {/* Authenticated but no store selected yet — no shell */}
      <Route
        path="/select-store"
        element={
          <RequireAuth>
            <PageBoundary>
              <SelectStorePage />
            </PageBoundary>
          </RequireAuth>
        }
      />
      <Route
        path="/create-store"
        element={
          <RequireAuth>
            <PageBoundary>
              <CreateStorePage />
            </PageBoundary>
          </RequireAuth>
        }
      />
      <Route path="/storefront" element={<StorefrontRoute />} />

      {/* Fully protected — needs auth + store selection */}
      <Route
        path="/*"
        element={
          <RequireAuth requireStore>
            <AppShell>
              <Routes>
                <Route path="/" element={<AuthenticatedHome />} />
                <Route
                  path="/pos"
                  element={
                    <PageBoundary>
                      <PosPage />
                    </PageBoundary>
                  }
                />
                <Route
                  path="/cashier-sessions"
                  element={
                    <PageBoundary>
                      <CashierSessionsPage />
                    </PageBoundary>
                  }
                />
                <Route
                  path="/products"
                  element={
                    <PageBoundary>
                      <ProductsPage />
                    </PageBoundary>
                  }
                />
                <Route
                  path="/item-categories"
                  element={
                    <PageBoundary>
                      <ItemCategoriesPage />
                    </PageBoundary>
                  }
                />
                <Route
                  path="/stock-ledger"
                  element={
                    <PageBoundary>
                      <StockLedgerPage />
                    </PageBoundary>
                  }
                />
                <Route
                  path="/stock-adjustment"
                  element={
                    <PageBoundary>
                      <StockAdjustmentPage />
                    </PageBoundary>
                  }
                />
                <Route
                  path="/users"
                  element={
                    <PageBoundary>
                      <UsersPage />
                    </PageBoundary>
                  }
                />
                <Route
                  path="/transactions"
                  element={
                    <PageBoundary>
                      <TransactionsPage />
                    </PageBoundary>
                  }
                />
                <Route
                  path="/transactions/print/:id"
                  element={
                    <PageBoundary>
                      <TransactionPrintPage />
                    </PageBoundary>
                  }
                />
                <Route
                  path="/setting"
                  element={
                    <PageBoundary>
                      <SettingsPage />
                    </PageBoundary>
                  }
                />
              </Routes>
            </AppShell>
          </RequireAuth>
        }
      />
    </Routes>
  );
};
