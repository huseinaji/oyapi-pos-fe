import { useEffect, useState, type FormEvent } from 'react';
import { Plus, RefreshCw, Search, Tag, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { TablePagination } from '@/components/ui/table-pagination';
import { AppButton } from '@/components/ui/app-button';
import { AppDialog } from '@/components/ui/app-dialog';
import { ConfirmDeleteDialog } from '@/components/ui/confirm-delete-dialog';
import { PageHeader } from '@/components/ui/page-header';
import { SectionCard } from '@/components/ui/section-card';
import {
  useCreateItemCategoryMutation,
  useDeleteItemCategoryMutation,
  useItemCategoriesPageQuery,
} from '@/lib/product/item-categories-store';
import type { StoreItemCategory } from '@/lib/product/product-types';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';

export default function ItemCategoriesPage() {
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [pagination, setPagination] = useState({ pageIndex: 0, pageSize: 10 });

  useEffect(() => {
    setPagination((current) => ({ ...current, pageIndex: 0 }));
  }, [search]);

  useEffect(() => {
    const timeoutId = window.setTimeout(() => {
      setDebouncedSearch(search);
    }, 300);

    return () => window.clearTimeout(timeoutId);
  }, [search]);

  const categoriesQuery = useItemCategoriesPageQuery(
    pagination.pageIndex + 1,
    pagination.pageSize,
    debouncedSearch.trim(),
  );
  const createMutation = useCreateItemCategoryMutation();
  const deleteMutation = useDeleteItemCategoryMutation();
  const categories = categoriesQuery.data?.rows ?? [];
  const totalCategories = categoriesQuery.data?.count ?? 0;
  const [createOpen, setCreateOpen] = useState(false);
  const [categoryName, setCategoryName] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<StoreItemCategory | null>(
    null,
  );
  useEffect(() => {
    if (!categoriesQuery.data) return;
    const lastPageIndex = Math.max(
      0,
      Math.ceil(totalCategories / pagination.pageSize) - 1,
    );
    if (pagination.pageIndex > lastPageIndex) {
      setPagination((current) => ({ ...current, pageIndex: lastPageIndex }));
    }
  }, [
    categoriesQuery.data,
    pagination.pageIndex,
    pagination.pageSize,
    totalCategories,
  ]);

  const handleCreate = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const name = categoryName.trim();
    if (!name) return;

    try {
      await createMutation.mutateAsync({ name });
      setCategoryName('');
      setCreateOpen(false);
      toast.success('Kategori Item berhasil terbuat', { description: name });
    } catch (error) {
      toast.error('Tidak bisa membuat Kategori Item', {
        description:
          error instanceof Error ? error.message : 'Tolong coba lagi.',
      });
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await deleteMutation.mutateAsync(deleteTarget.id);
      toast.success('Kategori Item berhasil dihapus', {
        description: deleteTarget.name,
      });
      setDeleteTarget(null);
    } catch (error) {
      toast.error('Tidak bisa menghapus Kategori Item', {
        description:
          error instanceof Error ? error.message : 'TOlong Coba lagi.',
      });
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Inventory"
        title="Kategori Item"
        description={`${totalCategories} kategori`}
        action={
          <AppButton variant="inverted" onClick={() => setCreateOpen(true)}>
            <Plus size={14} />
            <span className="ml-2">Tambah kategori</span>
          </AppButton>
        }
      />

      <SectionCard
        title="Categories"
        description="Manage the categories assigned to store items."
        flush
      >
        <div className="px-5 pb-4">
          <label className="flex h-10 min-w-0 items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--card)] px-3 text-sm focus-within:border-[var(--accent)] focus-within:ring-2 focus-within:ring-[var(--accent)]/15 sm:max-w-xs">
            <Search size={16} className="shrink-0 text-[var(--muted)]" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari kategori..."
              aria-label="Cari kategori item"
              className="w-full min-w-0 bg-transparent outline-none placeholder:text-[var(--muted)]"
            />
          </label>
        </div>

        {categoriesQuery.isLoading ? (
          <p className="border-t border-[var(--border)] px-5 py-8 text-center text-sm text-[var(--muted)]">
            Loading categories...
          </p>
        ) : categoriesQuery.isError ? (
          <div className="flex flex-col items-center gap-3 border-t border-[var(--border)] px-5 py-8 text-center">
            <p className="text-sm text-[var(--status-danger)]">
              Unable to load item categories.
            </p>
            <AppButton
              variant="secondary"
              onClick={() => void categoriesQuery.refetch()}
            >
              <RefreshCw size={14} />
              <span className="ml-2">Retry</span>
            </AppButton>
          </div>
        ) : categories.length === 0 ? (
          <div className="flex flex-col items-center gap-3 border-t border-[var(--border)] px-5 py-10 text-center">
            <Tag size={26} className="text-[var(--muted)]" />
            <p className="font-medium">
              {search.trim()
                ? 'Kategori tidak ditemukan'
                : 'No item categories yet'}
            </p>
            {!search.trim() && (
              <AppButton onClick={() => setCreateOpen(true)}>
                <Plus size={14} />
                <span className="ml-2">Add category</span>
              </AppButton>
            )}
          </div>
        ) : (
          <div className="border-t border-[var(--border)]">
            <Table>
              <TableHeader className="bg-[var(--surface-muted)]">
                <TableRow className="hover:bg-transparent">
                  <TableHead>Category</TableHead>
                  <TableHead>
                    <span className="block text-right">Actions</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {categories.map((category) => (
                  <TableRow key={category.id}>
                    <TableCell>
                      <span className="font-medium">{category.name}</span>
                    </TableCell>
                    <TableCell>
                      <div className="text-right">
                        <button
                          type="button"
                          title={`Delete ${category.name}`}
                          aria-label={`Delete ${category.name}`}
                          disabled={deleteMutation.isPending}
                          onClick={() => setDeleteTarget(category)}
                          className="inline-flex h-9 w-9 items-center justify-center rounded-full text-[var(--muted)] transition hover:bg-[var(--status-danger)]/10 hover:text-[var(--status-danger)] disabled:opacity-50"
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
        {totalCategories > 0 && (
          <TablePagination
            pagination={pagination}
            totalItems={totalCategories}
            onPageChange={(pageIndex) =>
              setPagination((current) => ({ ...current, pageIndex }))
            }
            onPageSizeChange={(pageSize) =>
              setPagination({ pageIndex: 0, pageSize })
            }
            itemLabel="category"
            itemLabelPlural="categories"
          />
        )}
      </SectionCard>

      <AppDialog
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="New item category"
        description="Add a category for items in this store."
        size="sm"
      >
        <form
          className="space-y-4"
          onSubmit={(event) => void handleCreate(event)}
        >
          <label
            className="block text-sm font-medium"
            htmlFor="item-category-name"
          >
            Category name
          </label>
          <input
            id="item-category-name"
            autoFocus
            required
            maxLength={100}
            value={categoryName}
            onChange={(event) => setCategoryName(event.target.value)}
            placeholder="e.g. Beverages"
            className="w-full rounded-[10px] border border-[var(--border)] bg-[var(--surface-muted)] px-3 py-2.5 text-sm outline-none focus:border-[var(--accent)]"
          />
          <div className="flex justify-end gap-2">
            <AppButton
              type="button"
              variant="secondary"
              onClick={() => setCreateOpen(false)}
            >
              Cancel
            </AppButton>
            <AppButton
              type="submit"
              disabled={!categoryName.trim() || createMutation.isPending}
            >
              <Plus size={14} />
              <span className="ml-2">Create</span>
            </AppButton>
          </div>
        </form>
      </AppDialog>

      <ConfirmDeleteDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        title="Delete item category?"
        description="Items assigned to this category may become uncategorized."
        itemName={deleteTarget?.name}
      />
    </div>
  );
}
