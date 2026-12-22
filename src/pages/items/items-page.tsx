import { useEffect, useRef, useState } from 'react';
import { FormProvider, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  Check,
  Search,
  Plus,
  Trash2,
  PencilLine,
  PackageOpen,
  RefreshCw,
  Eye,
  EyeOff,
  Image as ImageIcon,
} from 'lucide-react';
import { toast } from 'sonner';
import { AppButton } from '@/components/ui/app-button';
import { AppDialog } from '@/components/ui/app-dialog';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { ConfirmDeleteDialog } from '@/components/ui/confirm-delete-dialog';
import { PageHeader } from '@/components/ui/page-header';
import { RowActions } from '@/components/ui/row-actions';
import { SectionCard } from '@/components/ui/section-card';
import { TableSkeleton, CardGridSkeleton } from '@/components/ui/skeleton';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  getCoreRowModel,
  useReactTable,
  type ColumnDef,
  type PaginationState,
} from '@tanstack/react-table';

import { ApiError } from '@/lib/api';
import type { ApiItem } from '@/lib/product/product-types';
import {
  ITEM_TYPE_LABELS,
  ITEM_TYPE_OPTIONS,
  type ItemType,
} from '@/lib/product/product-types';
import { formatRp } from '@/lib/transaction-utils';
import {
  useCreateProductMutation,
  useDeleteProductMutation,
  useProductsPageQuery,
  useProductsQuery,
  useUpdateProductMutation,
} from '@/lib/product/product-store';
import {
  useCreateItemCategoryMutation,
  useItemCategoriesQuery,
} from '@/lib/product/item-categories-store';
import { ItemsPagination } from './items-pagination';
import { ItemsTable } from './items-table';
import { ProductImage } from '@/components/shared/product-image';
import { fileStorageApi } from '@/lib/file-storage/file-storage-api';
import { useIsMobile } from '@/hooks/use-mobile';
import {
  emptyItemForm,
  formToDto,
  formToUpdateDto,
  itemToForm,
  type ItemForm,
  formatItemType,
  formatUom,
  inputClass,
  itemSchema,
} from './item-form-model';
import { ItemFormDrawer } from './item-form-drawer';
import { ItemDetailDrawer } from './item-detail-drawer';
// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function getItemTypeBadgeClass(type: string): string {
  switch (type) {
    case 'finished_good':
      return 'bg-[var(--primary-foreground)] text-[var(--primary)]';
    case 'item_bundle':
      return 'bg-[var(--surface-accent)] text-[var(--primary)]';
    case 'raw_material':
      return 'border border-[var(--primary)] text-[var(--primary)]';
    default:
      return 'bg-[var(--surface-muted)] text-[var(--muted)]';
  }
}

function renderItemThumbnail(
  item: Pick<ApiItem, 'name' | 'imageFileId' | 'imageUrl'>,
) {
  return (
    <div
      data-slot="item-thumbnail"
      className="relative h-12 w-16 shrink-0 overflow-hidden rounded-lg border border-[var(--border)] bg-[var(--surface-muted)]"
    >
      <ImageIcon
        aria-hidden="true"
        className="absolute inset-0 m-auto size-5 text-(--muted)"
      />
      {(item.imageUrl || item.imageFileId) && (
        <ProductImage
          src={item.imageUrl ?? undefined}
          fileId={item.imageFileId}
          alt={item.name}
          className="absolute inset-0 size-full object-cover"
        />
      )}
    </div>
  );
}

function extractApiError(err: unknown): string {
  if (err instanceof ApiError) return err.message;
  if (err instanceof Error) return err.message;
  return 'An unexpected error occurred.';
}

// ---------------------------------------------------------------------------
// Page
// ---------------------------------------------------------------------------

export default function ProductsPage() {
  const isMobile = useIsMobile();
  const [query, setQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [selectedType, setSelectedType] = useState<'all' | ItemType>('all');
  const [pagination, setPagination] = useState<PaginationState>({
    pageIndex: 0,
    pageSize: 10,
  });

  useEffect(() => {
    const timeoutId = window.setTimeout(() => {
      setDebouncedQuery(query);
    }, 300);

    return () => window.clearTimeout(timeoutId);
  }, [query]);

  const productsQuery = useProductsPageQuery(
    pagination.pageIndex + 1,
    pagination.pageSize,
    {
      ...(debouncedQuery.trim() ? { q: debouncedQuery.trim() } : {}),
      ...(selectedCategory !== 'All' ? { categoryId: selectedCategory } : {}),
      ...(selectedType !== 'all' ? { type: selectedType } : {}),
    },
  );
  const componentItemsQuery = useProductsQuery({ type: 'raw_material' });
  const categoriesQuery = useItemCategoriesQuery();
  const createCategoryMutation = useCreateItemCategoryMutation();
  const createProductMutation = useCreateProductMutation();
  const updateProductMutation = useUpdateProductMutation();
  const deleteProductMutation = useDeleteProductMutation();
  const items = productsQuery.data?.rows ?? [];
  const categories = categoriesQuery.data?.rows ?? [];
  const rawMaterialItems = componentItemsQuery.data?.rows ?? [];
  const isLoading = productsQuery.isLoading;
  const storeError = productsQuery.isError ? 'Failed to load items' : null;

  const [formOpen, setFormOpen] = useState(false);
  const [saveConfirmationOpen, setSaveConfirmationOpen] = useState(false);
  const [isUploadingImage, setIsUploadingImage] = useState(false);
  const imageUploadRequestId = useRef(0);
  const [categoryDialogOpen, setCategoryDialogOpen] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState('');
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const editingItem = items.find((item) => item.id === editingId) ?? null;
  const [viewingItem, setViewingItem] = useState<ApiItem | null>(null);
  const [deletingItem, setDeletingItem] = useState<ApiItem | null>(null);
  const [formApiError, setFormApiError] = useState<string | null>(null);
  const formMethods = useForm<ItemForm, unknown, ItemForm>({
    resolver: zodResolver(itemSchema),
    defaultValues: emptyItemForm,
  });
  const {
    handleSubmit,
    reset,
    setValue,
    setError,
    formState: { isSubmitting: isSaving },
  } = formMethods;

  const handleImageFileChange = async (
    event: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      toast.error('Choose an image file.');
      return;
    }
    if (file.size > 1_500_000) {
      toast.error('Image must be smaller than 1.5 MB.');
      return;
    }

    const requestId = ++imageUploadRequestId.current;
    setIsUploadingImage(true);
    try {
      const uploadedImage = await fileStorageApi.uploadImage(file);
      if (requestId !== imageUploadRequestId.current) return;

      setValue('imageFileId', uploadedImage.id, {
        shouldDirty: true,
        shouldValidate: true,
      });
      setValue('imageUrl', uploadedImage.url, {
        shouldDirty: true,
        shouldValidate: true,
      });
      toast.success('Item image uploaded');
    } catch (error) {
      if (requestId === imageUploadRequestId.current) {
        toast.error('Unable to upload item image', {
          description: extractApiError(error),
        });
      }
    } finally {
      if (requestId === imageUploadRequestId.current) {
        setIsUploadingImage(false);
      }
    }
  };

  // Unique categories derived from loaded items
  const filterOptions = ['All', ...categories.map((category) => category.id)];

  const getCategoryName = (item: ApiItem) =>
    item.category?.name ??
    categories.find((category) => category.id === item.categoryId)?.name ??
    'Uncategorized';

  const pageSize = pagination.pageSize;
  const resetPage = () =>
    setPagination((current) => ({ ...current, pageIndex: 0 }));
  const resetFilters = () => {
    setQuery('');
    setSelectedCategory('All');
    setSelectedType('all');
    resetPage();
  };
  const totalItems = productsQuery.data?.count ?? 0;
  useEffect(() => {
    if (!productsQuery.data) return;
    const lastPageIndex = Math.max(0, Math.ceil(totalItems / pageSize) - 1);
    if (pagination.pageIndex > lastPageIndex) {
      setPagination((current) => ({ ...current, pageIndex: lastPageIndex }));
    }
  }, [pageSize, pagination.pageIndex, productsQuery.data, totalItems]);

  // ---------------------------------------------------------------------------
  // Dialog helpers
  // ---------------------------------------------------------------------------

  const openNew = () => {
    imageUploadRequestId.current += 1;
    setIsUploadingImage(false);
    setEditingId(null);
    setSaveConfirmationOpen(false);
    reset(emptyItemForm);
    setFormApiError(null);
    setFormOpen(true);
  };

  const openEdit = (item: ApiItem) => {
    imageUploadRequestId.current += 1;
    setIsUploadingImage(false);
    setViewingItem(null);
    setEditingId(item.id);
    setSaveConfirmationOpen(false);
    reset(itemToForm(item));
    setFormApiError(null);
    setFormOpen(true);
  };

  const openView = (item: ApiItem) => {
    setViewingItem(item);
  };

  const closeForm = () => {
    imageUploadRequestId.current += 1;
    setIsUploadingImage(false);
    setFormOpen(false);
    setEditingId(null);
    setSaveConfirmationOpen(false);
    setFormApiError(null);
  };

  const openDeleteConfirm = (item: ApiItem) => {
    setDeletingItem(item);
    setDeleteOpen(true);
  };

  const closeDeleteConfirm = () => {
    setDeleteOpen(false);
    setDeletingItem(null);
  };

  const closeCategoryDialog = () => {
    setCategoryDialogOpen(false);
    setNewCategoryName('');
  };

  const handleCreateCategory = async (
    event: React.FormEvent<HTMLFormElement>,
  ) => {
    event.preventDefault();
    const name = newCategoryName.trim();
    if (!name) return;

    try {
      const category = await createCategoryMutation.mutateAsync({ name });
      setValue('categoryId', category.id, { shouldDirty: true });
      closeCategoryDialog();
      toast.success('Item category created', { description: name });
    } catch (error) {
      toast.error('Unable to create item category', {
        description: extractApiError(error),
      });
    }
  };

  // ---------------------------------------------------------------------------
  // CRUD handlers
  // ---------------------------------------------------------------------------

  const validateItemBeforeSave = (formState: ItemForm) => {
    if (
      !editingId &&
      formState.type === 'finished_good' &&
      formState.initialStock === undefined
    ) {
      setError('initialStock', {
        type: 'manual',
        message: 'Enter the initial stock for this finished good.',
      });
      return false;
    }

    if (
      formState.type === 'item_bundle' &&
      formState.itemComponents.length === 0
    ) {
      setError('itemComponents', {
        type: 'manual',
        message: 'Add at least one component item to this bundle.',
      });
      return false;
    }

    return true;
  };

  const requestSaveConfirmation = (formState: ItemForm) => {
    if (isUploadingImage) return;
    setFormApiError(null);
    if (validateItemBeforeSave(formState)) {
      setSaveConfirmationOpen(true);
    }
  };

  const handleSave = async (formState: ItemForm) => {
    if (isUploadingImage) return;
    setFormApiError(null);
    if (!validateItemBeforeSave(formState)) return;

    try {
      const dto = formToDto(formState);
      if (editingId) {
        await updateProductMutation.mutateAsync({
          id: editingId,
          body: formToUpdateDto(formState),
        });
        toast.success('Product updated', {
          description: `"${formState.name}" saved.`,
        });
      } else {
        await createProductMutation.mutateAsync(dto);
        toast.success('Product created', {
          description: `"${formState.name}" added to catalog.`,
        });
      }
      closeForm();
    } catch (err) {
      setFormApiError(extractApiError(err));
    }
  };

  const confirmItemSave = () => {
    setSaveConfirmationOpen(false);
    void handleSubmit(handleSave)();
  };

  const handleConfirmDelete = async () => {
    if (!deletingItem) return;
    const shouldCloseForm = editingId === deletingItem.id;
    try {
      await deleteProductMutation.mutateAsync(deletingItem.id);
      toast.success('Product deleted', {
        description: `"${deletingItem.name}" removed from catalog.`,
      });
      closeDeleteConfirm();
      if (shouldCloseForm) closeForm();
    } catch (err) {
      toast.error('Failed to delete product', {
        description: extractApiError(err),
      });
    }
  };

  const handleToggleItemStatus = async (item: ApiItem) => {
    const nextStatus =
      item.status?.toLowerCase() === 'inactive' ? 'active' : 'inactive';

    try {
      await updateProductMutation.mutateAsync({
        id: item.id,
        body: { status: nextStatus },
      });
      toast.success(
        nextStatus === 'active' ? 'Item enabled' : 'Item disabled',
        {
          description: `"${item.name}" is now ${nextStatus}.`,
        },
      );
    } catch (err) {
      toast.error(
        nextStatus === 'active'
          ? 'Failed to enable item'
          : 'Failed to disable item',
        { description: extractApiError(err) },
      );
    }
  };

  const desktopColumns: ColumnDef<ApiItem>[] = [
    {
      accessorKey: 'name',
      header: 'Name',
      enableSorting: false,
      cell: ({ row }) => (
        <div className="flex min-w-0 items-center gap-3">
          {renderItemThumbnail(row.original)}
          <span className="min-w-0 truncate font-semibold text-[var(--primary)]">
            {row.original.name}
          </span>
        </div>
      ),
    },
    {
      accessorFn: (item) => formatItemType(item.type ?? ''),
      id: 'type',
      header: 'Item type',
      enableSorting: false,
      cell: ({ row }) => (
        <span
          className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${getItemTypeBadgeClass(row.original.type ?? '')}`}
        >
          {formatItemType(row.original.type ?? '')}
        </span>
      ),
    },
    {
      accessorFn: (item) => getCategoryName(item),
      id: 'category',
      header: 'Category',
      enableSorting: false,
      cell: ({ row }) => (
        <span className="block max-w-[12rem] truncate text-[var(--muted)]">
          {getCategoryName(row.original)}
        </span>
      ),
    },
    {
      accessorKey: 'uom',
      header: 'UOM',
      enableSorting: false,
      cell: ({ row }) => (
        <span className="text-[var(--muted)]">
          {formatUom(row.original.uom)}
        </span>
      ),
    },
    {
      accessorKey: 'sellingPrice',
      header: 'Selling price',
      enableSorting: false,
      cell: ({ row }) => (
        <span className="font-bold text-[var(--primary)]">
          {formatRp(row.original.sellingPrice)}
        </span>
      ),
    },
    {
      id: 'actions',
      enableSorting: false,
      cell: ({ row }) => (
        <div onClick={(event) => event.stopPropagation()}>
          <RowActions
            label={`Actions for ${row.original.name}`}
            actions={[
              {
                label: 'View details',
                icon: Eye,
                onClick: () => openView(row.original),
              },
              {
                label: 'Edit',
                icon: PencilLine,
                onClick: () => void openEdit(row.original),
              },
              {
                label:
                  row.original.status?.toLowerCase() === 'inactive'
                    ? 'Enable'
                    : 'Disable',
                icon:
                  row.original.status?.toLowerCase() === 'inactive'
                    ? Eye
                    : EyeOff,
                disabled: updateProductMutation.isPending,
                onClick: () => void handleToggleItemStatus(row.original),
              },
              {
                label: 'Delete',
                icon: Trash2,
                danger: true,
                onClick: () => openDeleteConfirm(row.original),
              },
            ]}
          />
        </div>
      ),
    },
  ];
  const mobileColumns: ColumnDef<ApiItem>[] = [
    {
      accessorKey: 'name',
      header: 'Product',
      enableSorting: false,
      cell: ({ row }) => (
        <div className="flex min-w-0 items-center gap-3">
          {renderItemThumbnail(row.original)}
          <div className="min-w-0 overflow-hidden">
            <p className="truncate text-sm font-semibold text-[var(--primary)]">
              {row.original.name}
            </p>
            <p className="mt-0.5 truncate text-xs text-[var(--muted)]">
              {formatItemType(row.original.type ?? '')} ·{' '}
              {getCategoryName(row.original)} · {formatUom(row.original.uom)}
            </p>
          </div>
        </div>
      ),
    },
    {
      accessorKey: 'sellingPrice',
      header: 'Price',
      enableSorting: false,
      cell: ({ row }) => (
        <div className="overflow-hidden">
          <p className="whitespace-nowrap text-sm font-semibold text-[var(--accent)]">
            {formatRp(row.original.sellingPrice)}
          </p>
        </div>
      ),
    },
  ];
  const desktopTable = useReactTable({
    data: items,
    columns: desktopColumns,
    getCoreRowModel: getCoreRowModel(),
    getRowId: (item) => item.id,
  });
  const mobileTable = useReactTable({
    data: items,
    columns: mobileColumns,
    getCoreRowModel: getCoreRowModel(),
    getRowId: (item) => item.id,
  });

  // ---------------------------------------------------------------------------
  // Render
  // ---------------------------------------------------------------------------

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Inventory"
        title="Items"
        description={`${totalItems} items in catalog`}
        action={
          <div className="hidden md:block">
            <AppButton
              variant="inverted"
              onClick={openNew}
              disabled={isLoading}
            >
              <Plus size={14} />
              <span className="ml-2">Add item</span>
            </AppButton>
          </div>
        }
      />

      <SectionCard
        title="Catalog"
        description="Search, filter, and manage your product inventory."
        flush
        action={
          <button
            type="button"
            onClick={resetFilters}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium text-[var(--accent)] transition hover:bg-[var(--surface-muted)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
          >
            <RefreshCw size={13} aria-hidden="true" />
            <span>Reset filters</span>
          </button>
        }
      >
        <div className="flex flex-col gap-3 px-5 pb-4">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <label className="flex h-10 min-w-0 items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--card)] px-3 text-sm focus-within:border-[var(--accent)] focus-within:ring-2 focus-within:ring-[var(--accent)]/15 sm:flex-1">
              <Search size={16} className="shrink-0 text-[var(--muted)]" />
              <input
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  resetPage();
                }}
                placeholder="Search by item name..."
                aria-label="Search items"
                className="min-w-0 w-full bg-transparent outline-none placeholder:text-[var(--muted)]"
              />
            </label>

            <Select
              value={selectedType}
              onValueChange={(value) => {
                if (
                  value === 'all' ||
                  value === 'raw_material' ||
                  value === 'finished_good' ||
                  value === 'item_bundle'
                ) {
                  setSelectedType(value);
                  resetPage();
                }
              }}
            >
              <SelectTrigger
                size="lg"
                aria-label="Filter by item type"
                className="w-full border-[var(--border)] bg-[var(--card)] px-3 text-[var(--primary)] transition-colors dark:bg-[var(--card)] hover:border-[var(--accent)] hover:bg-[var(--card)] hover:text-[var(--accent)] focus-visible:border-[var(--accent)] focus-visible:ring-2 focus-visible:ring-[var(--accent)]/25 active:scale-[0.99] active:bg-[var(--card)] data-[popup-open]:border-[var(--accent)] data-[popup-open]:bg-[var(--card)] data-[popup-open]:ring-2 data-[popup-open]:ring-[var(--accent)]/20 disabled:cursor-not-allowed disabled:opacity-50 sm:w-44 sm:shrink-0"
              >
                <SelectValue>
                  {selectedType === 'all'
                    ? 'All Types'
                    : ITEM_TYPE_LABELS[selectedType]}
                </SelectValue>
              </SelectTrigger>
              <SelectContent className="rounded-2xl border border-[var(--accent)]/30 bg-[var(--card)] p-0 shadow-[0_12px_28px_rgba(31,77,58,0.16)] ring-0">
                <SelectGroup>
                  <SelectItem
                    value="all"
                    className="min-h-10 rounded-[10px] px-3 py-2 text-[var(--primary)] transition-colors data-[selected]:bg-[var(--accent)]/12 data-[selected]:text-[var(--accent)] data-[highlighted]:bg-[var(--accent)]/12 data-[highlighted]:text-[var(--accent)] focus:bg-[var(--accent)]/12 focus:text-[var(--accent)]"
                  >
                    All Types
                  </SelectItem>
                  {ITEM_TYPE_OPTIONS.map((type) => (
                    <SelectItem
                      key={type}
                      value={type}
                      className="min-h-10 rounded-[10px] px-3 py-2 text-[var(--primary)] transition-colors data-[selected]:bg-[var(--accent)]/12 data-[selected]:text-[var(--accent)] data-[highlighted]:bg-[var(--accent)]/12 data-[highlighted]:text-[var(--accent)] focus:bg-[var(--accent)]/12 focus:text-[var(--accent)]"
                    >
                      {ITEM_TYPE_LABELS[type]}
                    </SelectItem>
                  ))}
                </SelectGroup>
              </SelectContent>
            </Select>
          </div>

          <div className="flex flex-wrap gap-2">
            {filterOptions.map((cat) => (
              <button
                type="button"
                key={cat}
                onClick={() => {
                  setSelectedCategory(cat);
                  resetPage();
                }}
                aria-pressed={selectedCategory === cat}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                  selectedCategory === cat
                    ? 'bg-[var(--accent-strong)] text-[var(--card)]'
                    : 'border border-[var(--border)] bg-[var(--card)] text-[var(--primary)] hover:bg-[var(--surface-muted)]'
                }`}
              >
                {cat === 'All'
                  ? cat
                  : (categories.find((category) => category.id === cat)?.name ??
                    cat)}
              </button>
            ))}
          </div>
        </div>

        {/* Loading state */}
        {isLoading && (
          <div className="mt-6">
            <div className="hidden md:block">
              <TableSkeleton rows={6} cols={6} />
            </div>
            <div className="md:hidden">
              <CardGridSkeleton count={4} />
            </div>
          </div>
        )}

        {/* Error state */}
        {!isLoading && storeError && (
          <div className="flex flex-col items-center gap-3 px-6 py-10 text-center">
            <p className="text-sm font-medium text-[var(--status-danger)]">
              Failed to load items. Please try again.
            </p>
            <AppButton
              variant="secondary"
              onClick={() => void productsQuery.refetch()}
            >
              <RefreshCw size={14} />
              <span className="ml-2">Retry</span>
            </AppButton>
          </div>
        )}

        {!isLoading && !storeError && (
          <>
            {items.length > 0 && (
              <div>
                <ItemsTable
                  desktopTable={desktopTable}
                  mobileTable={mobileTable}
                  onRowClick={openView}
                />

                <ItemsPagination
                  desktopTable={desktopTable}
                  mobileTable={mobileTable}
                  pagination={pagination}
                  totalItems={totalItems}
                  onPageChange={(pageIndex) =>
                    setPagination((current) => ({ ...current, pageIndex }))
                  }
                  onPageSizeChange={(pageSize) =>
                    setPagination({ pageIndex: 0, pageSize })
                  }
                />
              </div>
            )}

            {items.length === 0 && !isLoading && (
              <div className="flex flex-col items-center justify-center border-t border-[var(--border)] px-6 py-10 text-center">
                <PackageOpen className="mb-3 text-[var(--accent)]" size={28} />
                <p className="font-medium">No items matched your search.</p>
                <p className="mt-1 text-sm text-[var(--muted)]">
                  Try another keyword or add a new item.
                </p>
                <div className="mt-4 hidden md:block">
                  <AppButton variant="primary" onClick={openNew}>
                    <Plus size={14} />
                    <span className="ml-2">Add item</span>
                  </AppButton>
                </div>
              </div>
            )}
          </>
        )}
      </SectionCard>

      {/* Create / Edit drawer */}
      <ItemDetailDrawer
        item={viewingItem}
        open={Boolean(viewingItem)}
        isMobile={isMobile}
        onOpenChange={(open) => {
          if (!open) setViewingItem(null);
        }}
        onEdit={openEdit}
      />

      <FormProvider {...formMethods}>
        <ItemFormDrawer
          open={formOpen}
          editingId={editingId}
          editingItem={editingItem}
          isMobile={isMobile}
          isSaving={isSaving}
          isUploadingImage={isUploadingImage}
          formApiError={formApiError}
          categories={categories}
          categoriesLoading={categoriesQuery.isLoading}
          rawMaterialItems={rawMaterialItems}
          componentItemsLoading={componentItemsQuery.isLoading}
          componentItemsError={componentItemsQuery.isError}
          onClose={closeForm}
          onDelete={openDeleteConfirm}
          onSubmit={(event) => {
            void handleSubmit(requestSaveConfirmation)(event);
          }}
          onOpenCategory={() => setCategoryDialogOpen(true)}
          onImageChange={handleImageFileChange}
        />
      </FormProvider>

      <AlertDialog
        open={saveConfirmationOpen}
        onOpenChange={setSaveConfirmationOpen}
      >
        <AlertDialogContent
          size="sm"
          className="w-[calc(100%-1rem)] gap-0 overflow-hidden rounded-[20px] p-0 data-[size=sm]:max-w-[560px] data-[size=sm]:sm:max-w-[560px] sm:w-full"
        >
          <AlertDialogHeader className="grid grid-cols-[56px_minmax(0,1fr)] grid-rows-none place-items-start gap-x-5 gap-y-0 p-7 text-left sm:text-left">
            <div
              aria-hidden="true"
              className="grid size-14 shrink-0 place-items-center rounded-2xl bg-[var(--surface-accent)] text-[var(--primary)]"
            >
              <Check size={24} />
            </div>
            <div className="flex min-w-0 flex-col gap-2">
              <AlertDialogTitle className="text-xl font-semibold leading-7 text-[var(--primary)]">
                {editingId ? 'Save changes?' : 'Create item?'}
              </AlertDialogTitle>
              <AlertDialogDescription className="text-left text-base leading-7 text-[var(--muted)]">
                {editingId
                  ? 'Your updates will be published directly to the item catalog and visible immediately.'
                  : 'This item will be added to your catalog.'}
              </AlertDialogDescription>
            </div>
          </AlertDialogHeader>
          <AlertDialogFooter className="mx-0 mb-0 flex-row justify-end gap-3 rounded-none border-0 bg-[var(--surface-accent)]/30 p-5 sm:px-7">
            <AlertDialogCancel
              variant="ghost"
              size="lg"
              className="h-12 px-5 text-base font-semibold text-[var(--primary)]"
            >
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              type="button"
              onClick={confirmItemSave}
              size="lg"
              className="h-12 rounded-xl px-6 text-base font-semibold"
              disabled={isSaving || isUploadingImage}
            >
              {editingId ? 'Save changes' : 'Create item'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AppDialog
        open={categoryDialogOpen}
        onClose={closeCategoryDialog}
        title="New item category"
        description="Add a category for items in this store."
        size="sm"
      >
        <form
          className="flex flex-col gap-4"
          onSubmit={(event) => void handleCreateCategory(event)}
        >
          <label className="text-sm font-medium" htmlFor="item-category-name">
            Category name
          </label>
          <input
            id="item-category-name"
            autoFocus
            required
            maxLength={100}
            value={newCategoryName}
            onChange={(event) => setNewCategoryName(event.target.value)}
            placeholder="e.g. Beverages"
            className={inputClass(false)}
          />
          <div className="flex justify-end gap-2">
            <AppButton
              type="button"
              variant="secondary"
              onClick={closeCategoryDialog}
              disabled={createCategoryMutation.isPending}
            >
              Cancel
            </AppButton>
            <AppButton
              type="submit"
              disabled={
                !newCategoryName.trim() || createCategoryMutation.isPending
              }
            >
              <Plus size={14} />
              <span className="ml-2">
                {createCategoryMutation.isPending ? 'Creating…' : 'Create'}
              </span>
            </AppButton>
          </div>
        </form>
      </AppDialog>

      {/* Delete confirmation */}
      <ConfirmDeleteDialog
        open={deleteOpen}
        onClose={closeDeleteConfirm}
        onConfirm={() => void handleConfirmDelete()}
        title="Delete product"
        description="Are you sure you want to delete this product from the catalog?"
        itemName={deletingItem?.name}
      />

      {/* Mobile FAB */}
      <button
        onClick={openNew}
        className="fixed bottom-6 right-6 flex h-14 w-14 items-center justify-center rounded-full bg-[var(--accent-strong)] text-[var(--card)] shadow-[0_0_6px_rgba(0,0,0,0.24),0_8px_12px_rgba(0,0,0,0.14)] transition active:scale-95 md:hidden"
        aria-label="Add item"
      >
        <Plus size={22} />
      </button>
    </div>
  );
}
