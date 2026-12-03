import { useEffect, useMemo, useRef, useState } from 'react';
import { Controller, useFieldArray, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useNavigate } from 'react-router';
import {
  Search,
  Plus,
  Trash2,
  PencilLine,
  PackageOpen,
  Boxes,
  CircleDollarSign,
  FlaskConical,
  Layers,
  Save,
  RefreshCw,
  Check,
  Eye,
  EyeOff,
  Image as ImageIcon,
  X,
  CircleAlert,
} from 'lucide-react';
import { toast } from 'sonner';
import { AppButton } from '@/components/ui/app-button';
import { Badge } from '@/components/ui/badge';
import { AppDialog } from '@/components/ui/app-dialog';
import { ConfirmDeleteDialog } from '@/components/ui/confirm-delete-dialog';
import {
  Drawer,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
} from '@/components/ui/drawer';
import { PageHeader } from '@/components/ui/page-header';
import { RowActions } from '@/components/ui/row-actions';
import { SectionCard } from '@/components/ui/section-card';
import { AppSelect } from '@/components/ui/app-select';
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
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import {
  getCoreRowModel,
  useReactTable,
  type ColumnDef,
  type PaginationState,
} from '@tanstack/react-table';

import { ApiError } from '@/lib/api';
import type {
  ApiItem,
  CreateItemDto,
  ItemUom,
  ItemBundleComponentDto,
  UpdateItemDto,
} from '@/lib/product/product-types';
import {
  ITEM_TYPE_LABELS,
  ITEM_TYPE_OPTIONS,
  ITEM_UOM_LABELS,
  ITEM_UOM_OPTIONS,
  type ItemType,
} from '@/lib/product/product-types';
import { formatRp } from '@/lib/transaction-utils';
import {
  Field,
  FieldContent,
  FieldGroup,
  FieldTitle,
  FieldDescription,
  FieldError,
  FieldLabel,
} from '@/components/ui/field';
import { Checkbox } from '@/components/ui/checkbox';
import {
  useCreateProductMutation,
  useDeleteProductMutation,
  useProductsPageQuery,
  useProductsQuery,
  useUpdateProductMutation,
} from '@/lib/product/product-store';
import { FormField } from '@/components/layout/form-field';
import {
  useCreateItemCategoryMutation,
  useItemCategoriesQuery,
} from '@/lib/product/item-categories-store';
import { ItemsPagination } from './items-pagination';
import { ItemsTable } from './items-table';
import { ItemDetailDrawer } from './item-detail-drawer';
import { ProductImage } from '@/components/shared/product-image';
import { fileStorageApi } from '@/lib/file-storage/file-storage-api';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

const itemSchema = z
  .object({
    name: z.string().trim().min(1, 'Item name is required.'),
    imageFileId: z.string().optional(),
    imageUrl: z.string().optional(),
    description: z.string(),
    type: z.string().min(1, 'Item type is required.'),
    categoryId: z.string().optional(),
    uom: z.string().min(1, 'Unit of measure is required.'),
    basePrice: z.number().min(0, 'Base price cannot be negative.'),
    sellingPrice: z.number().positive('Selling price must be greater than 0.'),
    isMaintainStock: z.boolean(),
    isDisabled: z.boolean(),
    initialStock: z
      .number()
      .int()
      .min(0, 'Initial stock cannot be negative.')
      .optional(),
    itemComponents: z.array(
      z.object({
        componentItemId: z.string().min(1, 'Select a component item.'),
        qty: z.number().min(1, 'Quantity must be at least 1.'),
      }),
    ),
  })
  .superRefine((form, context) => {
    if (form.type !== 'item_bundle') return;

    const selectedComponentIds = new Set<string>();
    form.itemComponents.forEach((component, index) => {
      if (!component.componentItemId) {
        context.addIssue({
          code: 'custom',
          path: ['itemComponents', index, 'componentItemId'],
          message: 'Select a component item.',
        });
      } else if (selectedComponentIds.has(component.componentItemId)) {
        context.addIssue({
          code: 'custom',
          path: ['itemComponents', index, 'componentItemId'],
          message: 'Each component item can only be added once.',
        });
      }
      selectedComponentIds.add(component.componentItemId);
    });
  });

type ItemForm = z.infer<typeof itemSchema>;

const emptyForm: ItemForm = {
  name: '',
  imageFileId: '',
  imageUrl: '',
  description: '',
  type: ITEM_TYPE_OPTIONS[0],
  categoryId: '',
  uom: ITEM_UOM_OPTIONS[0],
  basePrice: 0,
  sellingPrice: 0,
  isMaintainStock: false,
  isDisabled: false,
  initialStock: undefined,
  itemComponents: [],
};

const ITEM_TYPE_DESCRIPTIONS: Record<ItemType, string> = {
  finished_good: 'Ready to sell',
  raw_material: 'Used in recipes',
  item_bundle: 'Sold as a set',
};

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function formatItemType(type: string): string {
  return ITEM_TYPE_LABELS[type as ItemType] ?? type;
}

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

function formatUom(uom: string): string {
  return ITEM_UOM_LABELS[uom as ItemUom] ?? uom.toUpperCase();
}

function renderItemThumbnail(
  item: Pick<ApiItem, 'name' | 'imageFileId' | 'imageUrl'>,
) {
  return (
    <div
      data-slot="item-thumbnail"
      className="relative size-10 shrink-0 overflow-hidden rounded-lg border border-[var(--border)] bg-[var(--surface-muted)]"
    >
      <ImageIcon
        aria-hidden="true"
        className="absolute inset-0 m-auto size-4 text-[var(--muted)]"
      />
      {(item.imageUrl || item.imageFileId) && (
        <ProductImage
          src={item.imageUrl ?? undefined}
          fileId={item.imageFileId}
          alt=""
          className="absolute inset-0 size-full object-cover"
        />
      )}
    </div>
  );
}

function itemToForm(item: ApiItem): ItemForm {
  return {
    name: item.name,
    imageFileId: item.imageFileId ?? '',
    imageUrl: item.imageUrl ?? '',
    description: item.description ?? '',
    type: item.type ?? ITEM_TYPE_OPTIONS[0],
    categoryId: item.categoryId ?? '',
    uom: item.uom,
    basePrice: item.basePrice,
    sellingPrice: item.sellingPrice,
    isMaintainStock: item.isMaintainStock,
    isDisabled: item.status?.toLowerCase() === 'inactive',
    initialStock: 0,
    itemComponents: (item.itemComponents ?? []).map(
      ({ componentItemId, qty }) => ({ componentItemId, qty }),
    ),
  };
}

function formToDto(form: ItemForm): CreateItemDto {
  return {
    name: form.name.trim(),
    ...(form.imageFileId?.trim()
      ? { imageFileId: form.imageFileId.trim() }
      : {}),
    description: form.description.trim(),
    type: form.type.trim(),
    ...(form.categoryId ? { categoryId: form.categoryId } : {}),
    uom: form.uom.trim(),
    basePrice: form.basePrice,
    sellingPrice: form.sellingPrice,
    isMaintainStock: form.type === 'item_bundle' ? false : form.isMaintainStock,
    ...(form.type === 'item_bundle'
      ? {
          itemComponents: form.itemComponents.map(
            ({ componentItemId, qty }): ItemBundleComponentDto => ({
              componentItemId,
              qty,
            }),
          ),
        }
      : form.initialStock !== undefined
        ? { initialStock: form.initialStock }
        : {}),
  };
}

function formToUpdateDto(form: ItemForm): UpdateItemDto {
  const { initialStock: _initialStock, ...updateDto } = formToDto(form);
  return {
    ...updateDto,
    imageFileId: form.imageFileId?.trim() || null,
    status: form.isDisabled ? 'inactive' : 'active',
  };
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
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [selectedType, setSelectedType] = useState<'all' | ItemType>('all');
  const [pagination, setPagination] = useState<PaginationState>({
    pageIndex: 0,
    pageSize: 10,
  });
  const productsQuery = useProductsPageQuery(
    pagination.pageIndex + 1,
    pagination.pageSize,
    {
      ...(query.trim() ? { name: query.trim() } : {}),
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
  const rawMaterialItems = useMemo(
    () => componentItemsQuery.data?.rows ?? [],
    [componentItemsQuery.data?.rows],
  );
  const isLoading = productsQuery.isLoading;
  const storeError = productsQuery.isError ? 'Failed to load items' : null;

  const [formOpen, setFormOpen] = useState(false);
  const [isUploadingImage, setIsUploadingImage] = useState(false);
  const imageUploadRequestId = useRef(0);
  const [categoryDialogOpen, setCategoryDialogOpen] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState('');
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const editingItem = items.find((item) => item.id === editingId) ?? null;
  const [deletingItem, setDeletingItem] = useState<ApiItem | null>(null);
  const [detailItem, setDetailItem] = useState<ApiItem | null>(null);
  const [detailOpen, setDetailOpen] = useState(false);
  const [formApiError, setFormApiError] = useState<string | null>(null);
  const {
    register,
    control,
    handleSubmit,
    reset,
    setValue,
    setError,
    clearErrors,
    watch,
    formState: {
      errors: formErrors,
      isDirty: isFormDirty,
      isSubmitting: isSaving,
    },
  } = useForm<ItemForm, unknown, ItemForm>({
    resolver: zodResolver(itemSchema),
    defaultValues: emptyForm,
  });
  const {
    fields: componentFields,
    append: appendComponent,
    remove: removeComponent,
  } = useFieldArray({ control, name: 'itemComponents' });
  const imageUrl = watch('imageUrl');
  const imageFileId = watch('imageFileId');
  const selectedItemType = watch('type');
  const isBundle = selectedItemType === 'item_bundle';
  const maintainStock = watch('isMaintainStock');
  const basePrice = watch('basePrice');
  const sellingPrice = watch('sellingPrice');
  const marginAmount = sellingPrice - basePrice;
  const marginRate =
    sellingPrice > 0 ? Math.round((marginAmount / sellingPrice) * 100) : 0;
  const selectedComponents = watch('itemComponents');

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
  const filterOptions = useMemo(
    () => ['All', ...categories.map((category) => category.id)],
    [categories],
  );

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
    reset(emptyForm);
    setFormApiError(null);
    setFormOpen(true);
  };

  const openEdit = (item: ApiItem) => {
    imageUploadRequestId.current += 1;
    setIsUploadingImage(false);
    setDetailOpen(false);
    setEditingId(item.id);
    reset(itemToForm(item));
    setFormApiError(null);
    setFormOpen(true);
  };

  const openDetail = (item: ApiItem) => {
    setDetailItem(item);
    setDetailOpen(true);
  };

  const closeForm = () => {
    imageUploadRequestId.current += 1;
    setIsUploadingImage(false);
    setFormOpen(false);
    setEditingId(null);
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

  const handleSave = async (formState: ItemForm) => {
    if (isUploadingImage) return;
    setFormApiError(null);
    if (
      !editingId &&
      formState.type === 'finished_good' &&
      formState.initialStock === undefined
    ) {
      setError('initialStock', {
        type: 'manual',
        message: 'Enter the initial stock for this finished good.',
      });
      return;
    }

    if (
      formState.type === 'item_bundle' &&
      formState.itemComponents.length === 0
    ) {
      setError('itemComponents', {
        type: 'manual',
        message: 'Add at least one component item to this bundle.',
      });
      return;
    }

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

  const handleConfirmDelete = async () => {
    if (!deletingItem) return;
    try {
      await deleteProductMutation.mutateAsync(deletingItem.id);
      toast.success('Product deleted', {
        description: `"${deletingItem.name}" removed from catalog.`,
      });
      closeDeleteConfirm();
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
      console.log(item);
      setDetailItem((current) =>
        current?.id === item.id ? { ...current, status: nextStatus } : current,
      );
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

  const desktopColumns = useMemo<ColumnDef<ApiItem>[]>(
    () => [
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
    ],
    [
      getCategoryName,
      handleToggleItemStatus,
      openDeleteConfirm,
      openEdit,
      pageSize,
      pagination.pageIndex,
      updateProductMutation.isPending,
    ],
  );
  const mobileColumns = useMemo<ColumnDef<ApiItem>[]>(
    () => [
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
    ],
    [
      getCategoryName,
      handleToggleItemStatus,
      openDeleteConfirm,
      openEdit,
      pageSize,
      pagination.pageIndex,
      updateProductMutation.isPending,
    ],
  );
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
          <div className="flex flex-col gap-2 sm:flex-row">
            <label className="flex h-10 min-w-0 items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--card)] px-3 text-sm focus-within:border-[var(--accent)] focus-within:ring-2 focus-within:ring-[var(--accent)]/15">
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
                aria-label="Filter by item type"
                className="w-full rounded-xl border-[var(--border)] px-3 text-[var(--primary)] transition-colors hover:border-[var(--accent)] hover:bg-[var(--card)] hover:text-[var(--accent)] focus-visible:border-[var(--accent)] focus-visible:ring-2 focus-visible:ring-[var(--accent)]/25 active:scale-[0.99] active:bg-[var(--card)] data-[popup-open]:border-[var(--accent)] data-[popup-open]:bg-[var(--card)] data-[popup-open]:ring-2 data-[popup-open]:ring-[var(--accent)]/20 disabled:cursor-not-allowed disabled:opacity-50 sm:w-44"
              >
                <SelectValue>
                  {selectedType === 'all'
                    ? 'All Types'
                    : ITEM_TYPE_LABELS[selectedType]}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectGroup>
                  <SelectItem value="all">All Types</SelectItem>
                  {ITEM_TYPE_OPTIONS.map((type) => (
                    <SelectItem key={type} value={type}>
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
                  onRowClick={openDetail}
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
      <Drawer
        open={formOpen}
        onOpenChange={(open) => {
          if (open) setFormOpen(true);
          else closeForm();
        }}
        swipeDirection="right"
      >
        <DrawerContent className="w-full md:w-[28rem]">
          <DrawerHeader className="shrink-0 border-b border-[var(--border)] px-4 py-3 text-left">
            <div className="flex items-start justify-between gap-4">
              <div>
                <DrawerTitle className="text-lg font-bold text-[var(--primary)]">
                  {editingId ? 'Edit item' : 'New item'}
                </DrawerTitle>
              </div>
              <button
                type="button"
                onClick={closeForm}
                disabled={isSaving}
                aria-label="Close item form"
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[var(--muted)] transition hover:bg-[var(--surface-muted)] hover:text-[var(--primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] disabled:opacity-50"
              >
                <X size={16} />
              </button>
            </div>
          </DrawerHeader>
          <form
            id="product-form"
            className="flex min-h-0 flex-1 flex-col overflow-hidden"
            onSubmit={(event) => {
              void handleSubmit(handleSave)(event);
            }}
          >
            <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-4 py-4">
              {formApiError && (
                <div className="rounded-[12px] border border-[var(--status-danger)]/20 bg-[var(--status-danger)]/5 p-3 text-sm text-[var(--status-danger)]">
                  {formApiError}
                </div>
              )}
              <section className="rounded-[12px] border border-[var(--border)] bg-[var(--card)] p-4">
                <h3 className="flex items-center gap-2 text-sm font-bold uppercase tracking-wide text-[var(--primary)]">
                  <ImageIcon
                    aria-hidden="true"
                    size={15}
                    className="text-[var(--accent-strong)]"
                  />
                  Item identity &amp; photo
                </h3>
                <FieldGroup className="mt-4 gap-4">
                  <div className="flex items-center gap-3 rounded-xl border border-dashed border-[var(--border-strong)] bg-[var(--surface-muted)]/50 p-3">
                    {imageUrl || imageFileId ? (
                      <ProductImage
                        src={imageUrl || undefined}
                        fileId={imageFileId}
                        alt="Item preview"
                        className="size-14 shrink-0 rounded-lg border border-[var(--border)] object-cover"
                        onUrlRefresh={(url) =>
                          setValue('imageUrl', url, {
                            shouldDirty: true,
                            shouldValidate: true,
                          })
                        }
                      />
                    ) : (
                      <div className="flex size-14 shrink-0 items-center justify-center rounded-lg bg-[var(--primary-foreground)] text-[var(--primary)]">
                        <ImageIcon aria-hidden="true" size={20} />
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-[var(--primary)]">
                        Item image
                      </p>
                      <p
                        className="mt-0.5 text-xs text-[var(--muted)]"
                        aria-live="polite"
                      >
                        {isUploadingImage
                          ? 'Uploading image…'
                          : 'Max 1.5 MB. PNG, JPG, or WebP.'}
                      </p>
                      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
                        <label
                          className={`inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--card)] px-2.5 py-1.5 text-xs font-medium text-[var(--primary)] transition focus-within:outline-none focus-within:ring-2 focus-within:ring-[var(--accent)] ${
                            isUploadingImage
                              ? 'cursor-wait opacity-60'
                              : 'cursor-pointer hover:bg-[var(--surface-muted)]'
                          }`}
                        >
                          <input
                            type="file"
                            accept="image/*"
                            onChange={handleImageFileChange}
                            disabled={isUploadingImage}
                            className="sr-only"
                          />
                          {isUploadingImage ? 'Uploading…' : 'Upload image'}
                        </label>
                        {(imageUrl || imageFileId) && (
                          <button
                            type="button"
                            onClick={() => {
                              setValue('imageFileId', '', {
                                shouldDirty: true,
                              });
                              setValue('imageUrl', '', { shouldDirty: true });
                            }}
                            disabled={isUploadingImage}
                            aria-label="Remove item image"
                            className="inline-flex size-7 items-center justify-center rounded-md text-[var(--muted)] transition hover:bg-[var(--surface-muted)] hover:text-[var(--status-danger)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
                          >
                            <X aria-hidden="true" size={14} />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                  <FormField
                    label="Item name"
                    htmlFor="item-name"
                    required
                    error={formErrors.name?.message}
                  >
                    <input
                      id="item-name"
                      {...register('name')}
                      placeholder="e.g. Caffè Latte"
                      className={inputClass(!!formErrors.name)}
                    />
                  </FormField>
                  <FormField label="Description" htmlFor="item-description">
                    <textarea
                      id="item-description"
                      {...register('description')}
                      rows={2}
                      placeholder="Add a short description..."
                      className={`${inputClass(false)} min-h-10 resize-y`}
                    />
                  </FormField>
                </FieldGroup>
              </section>

              <section className="rounded-[12px] border border-[var(--border)] bg-[var(--card)] p-4">
                <h3 className="flex items-center gap-2 text-sm font-bold uppercase tracking-wide text-[var(--primary)]">
                  <Boxes
                    aria-hidden="true"
                    size={15}
                    className="text-[var(--accent-strong)]"
                  />
                  Type &amp; classification
                </h3>
                <FieldGroup className="mt-4 gap-4">
                  <fieldset className="flex flex-col gap-2">
                    <legend className="text-sm font-medium text-[var(--primary)]">
                      Item type{' '}
                      <span className="text-[var(--status-danger)]">*</span>
                    </legend>
                    <Controller
                      name="type"
                      control={control}
                      render={({ field }) => (
                        <div className="grid grid-cols-3 gap-2">
                          {ITEM_TYPE_OPTIONS.map((type) => {
                            const selected = field.value === type;
                            const TypeIcon =
                              type === 'raw_material'
                                ? FlaskConical
                                : type === 'item_bundle'
                                  ? Boxes
                                  : PackageOpen;
                            return (
                              <label
                                key={type}
                                className={`flex min-h-24 cursor-pointer flex-col rounded-xl border p-3 transition-colors focus-within:ring-1 focus-within:ring-[var(--accent)] ${
                                  selected
                                    ? 'border-[var(--accent)] bg-[var(--surface-accent)]'
                                    : 'border-[var(--border)] bg-[var(--card)] hover:bg-[var(--surface-muted)]'
                                }`}
                              >
                                <input
                                  type="radio"
                                  name={field.name}
                                  value={type}
                                  checked={selected}
                                  ref={selected ? field.ref : undefined}
                                  aria-invalid={Boolean(formErrors.type)}
                                  onChange={() => {
                                    field.onChange(type);
                                    if (type !== 'finished_good') {
                                      clearErrors('initialStock');
                                    }
                                  }}
                                  onBlur={field.onBlur}
                                  className="sr-only"
                                />
                                <span className="flex w-full items-center justify-between">
                                  <TypeIcon
                                    aria-hidden="true"
                                    size={17}
                                    className={
                                      selected
                                        ? 'text-[var(--accent-strong)]'
                                        : 'text-[var(--muted)]'
                                    }
                                  />
                                  {selected && (
                                    <span className="inline-flex size-5 items-center justify-center rounded-full bg-[var(--accent-strong)] text-[var(--card)]">
                                      <Check aria-hidden="true" size={12} />
                                    </span>
                                  )}
                                </span>
                                <span className="mt-2 text-left text-xs font-semibold text-[var(--primary)]">
                                  {formatItemType(type)}
                                </span>
                                <span className="mt-0.5 text-left text-[10px] leading-tight text-[var(--muted)]">
                                  {ITEM_TYPE_DESCRIPTIONS[type]}
                                </span>
                              </label>
                            );
                          })}
                        </div>
                      )}
                    />
                    {formErrors.type?.message && (
                      <p className="text-xs text-[var(--status-danger)]">
                        {formErrors.type.message}
                      </p>
                    )}
                  </fieldset>

                  <FieldGroup className="grid grid-cols-2 gap-3">
                    <FormField label="Category">
                      <Controller
                        name="categoryId"
                        control={control}
                        render={({ field }) => (
                          <div className="flex min-w-0 flex-col items-start gap-1">
                            <AppSelect
                              aria-label="Category"
                              value={field.value ?? ''}
                              onValueChange={field.onChange}
                              options={[
                                { value: '', label: 'Uncategorized' },
                                ...categories.map((category) => ({
                                  value: category.id,
                                  label: category.name,
                                })),
                              ]}
                              className={selectClass()}
                              disabled={categoriesQuery.isLoading}
                            />
                            <button
                              type="button"
                              onClick={() => setCategoryDialogOpen(true)}
                              className="inline-flex h-7 items-center gap-1 rounded-md px-1 text-xs font-semibold text-[var(--accent-strong)] transition hover:bg-[var(--surface-accent)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
                            >
                              <Plus aria-hidden="true" size={14} />
                              Add category
                            </button>
                          </div>
                        )}
                      />
                    </FormField>
                    <FormField
                      label="Unit of measure"
                      required
                      error={formErrors.uom?.message}
                    >
                      <Controller
                        name="uom"
                        control={control}
                        render={({ field }) => (
                          <AppSelect
                            aria-label="Unit of measure"
                            value={field.value}
                            onValueChange={field.onChange}
                            options={[
                              {
                                value: '',
                                label: 'Select UOM…',
                                disabled: true,
                              },
                              ...ITEM_UOM_OPTIONS.map((uom) => ({
                                value: uom,
                                label: formatUom(uom),
                              })),
                            ]}
                            className={selectClass()}
                          />
                        )}
                      />
                    </FormField>
                  </FieldGroup>
                </FieldGroup>
              </section>

              {isBundle && (
                <section
                  aria-labelledby="bundle-components-heading"
                  className="rounded-[12px] border border-[var(--accent)]/50 bg-[var(--surface-accent)]/35 p-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h3
                        id="bundle-components-heading"
                        className="flex items-center gap-2 text-sm font-semibold text-[var(--accent-strong)]"
                      >
                        <Layers aria-hidden="true" size={15} />
                        Bundle components
                      </h3>
                      <p className="mt-1 text-xs text-[var(--muted)]">
                        Choose existing items and the quantity included in one
                        bundle.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        appendComponent({ componentItemId: '', qty: 1 });
                        clearErrors('itemComponents');
                      }}
                      disabled={
                        rawMaterialItems.length === 0 ||
                        componentItemsQuery.isLoading
                      }
                      className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border border-[var(--accent)] bg-[var(--card)] px-3 text-xs font-semibold text-[var(--accent-strong)] transition hover:bg-[var(--surface-accent)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <Plus aria-hidden="true" size={14} />
                      Add component
                    </button>
                  </div>

                  {formErrors.itemComponents?.message && (
                    <p className="mt-3 text-xs text-[var(--status-danger)]">
                      {formErrors.itemComponents.message}
                    </p>
                  )}
                  {componentItemsQuery.isError && (
                    <p className="mt-3 text-xs text-[var(--status-danger)]">
                      Unable to load items for the bundle. Try again after
                      reloading the catalog.
                    </p>
                  )}

                  {componentFields.length > 0 && (
                    <div className="mt-3 flex flex-col gap-2">
                      {componentFields.map((component, index) => {
                        const selectedId =
                          selectedComponents[index]?.componentItemId;
                        const existingComponent = items
                          .find((item) => item.id === editingId)
                          ?.itemComponents?.find(
                            (itemComponent) =>
                              itemComponent.componentItemId === selectedId,
                          );
                        const componentError =
                          formErrors.itemComponents?.[index]?.componentItemId
                            ?.message;
                        const quantityError =
                          formErrors.itemComponents?.[index]?.qty?.message;
                        const componentOptions = rawMaterialItems
                          .filter(
                            (item) =>
                              item.id === selectedId ||
                              !selectedComponents.some(
                                (selected, selectedIndex) =>
                                  selectedIndex !== index &&
                                  selected.componentItemId === item.id,
                              ),
                          )
                          .map((item) => ({
                            value: item.id,
                            label: `${item.name} · ${formatItemType(item.type ?? '')}`,
                          }));

                        return (
                          <div
                            key={component.id}
                            data-slot="bundle-component-row"
                            className="grid grid-cols-[minmax(0,1fr)_5rem_2rem] items-end gap-2 rounded-md border border-[var(--border)] bg-[var(--card)] p-3"
                          >
                            <FormField
                              label={`Component item ${index + 1}`}
                              required
                              error={componentError}
                            >
                              <Controller
                                name={`itemComponents.${index}.componentItemId`}
                                control={control}
                                render={({ field }) => (
                                  <AppSelect
                                    value={field.value}
                                    valueLabel={
                                      existingComponent?.componentItem?.name
                                        ? `${existingComponent.componentItem.name} · existing component`
                                        : undefined
                                    }
                                    onValueChange={field.onChange}
                                    placeholder={
                                      componentItemsQuery.isLoading
                                        ? 'Loading items…'
                                        : componentOptions.length
                                          ? 'Select an item'
                                          : 'No component items available'
                                    }
                                    options={componentOptions}
                                    disabled={
                                      componentItemsQuery.isLoading ||
                                      rawMaterialItems.length === 0
                                    }
                                    className={`${selectClass()} min-w-0 [&>button>span:first-child]:min-w-0 [&>button>span:first-child]:truncate`}
                                  />
                                )}
                              />
                            </FormField>

                            <FormField
                              label="Quantity"
                              required
                              error={quantityError}
                            >
                              <Controller
                                name={`itemComponents.${index}.qty`}
                                control={control}
                                render={({ field }) => (
                                  <input
                                    type="number"
                                    min={1}
                                    step="any"
                                    aria-label={`Quantity for component ${index + 1}`}
                                    value={field.value}
                                    onChange={(event) =>
                                      field.onChange(Number(event.target.value))
                                    }
                                    className={`${inputClass(!!quantityError)} px-2`}
                                  />
                                )}
                              />
                            </FormField>

                            <button
                              type="button"
                              onClick={() => {
                                removeComponent(index);
                                clearErrors('itemComponents');
                              }}
                              aria-label={`Remove component ${index + 1}`}
                              className="mb-1 inline-flex size-8 items-center justify-center rounded-lg text-[var(--status-danger)] transition hover:bg-[var(--status-danger)]/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--status-danger)]"
                            >
                              <Trash2 aria-hidden="true" size={15} />
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </section>
              )}

              <section className="rounded-[12px] border border-[var(--border)] bg-[var(--card)] p-4">
                <div className="flex items-center justify-between gap-3">
                  <h3 className="flex items-center gap-2 text-sm font-bold uppercase tracking-wide text-[var(--primary)]">
                    <CircleDollarSign
                      aria-hidden="true"
                      size={15}
                      className="text-[var(--accent-strong)]"
                    />
                    Price &amp; availability
                  </h3>
                  <Badge
                    variant="outline"
                    className={`shrink-0 gap-1 ${
                      marginAmount >= 0
                        ? 'border-[var(--accent)] bg-[var(--surface-accent)] text-[var(--accent-strong)]'
                        : 'border-[var(--status-danger)] bg-[var(--status-danger)]/5 text-[var(--status-danger)]'
                    }`}
                  >
                    Margin {formatRp(marginAmount)} ({marginRate}%)
                  </Badge>
                </div>
                <FieldGroup className="mt-4 gap-4">
                  <FieldGroup className="grid grid-cols-2 gap-3">
                    <FormField
                      label="Base price"
                      error={formErrors.basePrice?.message}
                    >
                      <Controller
                        name="basePrice"
                        control={control}
                        render={({ field }) => (
                          <div className="relative">
                            <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-xs text-[var(--muted)]">
                              Rp
                            </span>
                            <input
                              type="number"
                              min={0}
                              value={field.value || ''}
                              onChange={(event) =>
                                field.onChange(Number(event.target.value))
                              }
                              placeholder="0"
                              className={`${inputClass(!!formErrors.basePrice)} pl-9 text-right`}
                            />
                          </div>
                        )}
                      />
                    </FormField>
                    <FormField
                      label="Selling price"
                      required
                      error={formErrors.sellingPrice?.message}
                    >
                      <Controller
                        name="sellingPrice"
                        control={control}
                        render={({ field }) => (
                          <div className="relative">
                            <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-xs text-[var(--muted)]">
                              Rp
                            </span>
                            <input
                              type="number"
                              min={0}
                              value={field.value || ''}
                              onChange={(event) =>
                                field.onChange(Number(event.target.value))
                              }
                              placeholder="0"
                              className={`${inputClass(!!formErrors.sellingPrice)} pl-9 text-right`}
                            />
                          </div>
                        )}
                      />
                    </FormField>
                  </FieldGroup>

                  <div
                    className={`grid gap-3 ${editingId ? 'grid-cols-2' : 'grid-cols-1'}`}
                  >
                    {editingId ? (
                      <FormField
                        disabled
                        label="Initial stock"
                        description={
                          isBundle
                            ? 'Initial stock is not used for bundle items.'
                            : 'Current on-hand quantity is read-only. Use Stock adjustment to change it.'
                        }
                      >
                        <input
                          type="text"
                          aria-label="Initial stock"
                          disabled
                          value={
                            isBundle
                              ? 'Not used for bundles'
                              : maintainStock
                                ? `${editingItem?.bin?.actualQty ?? 0} ${formatUom(editingItem?.uom ?? watch('uom'))}`
                                : 'Not tracked'
                          }
                          className={`${inputClass(false, true)} text-right`}
                        />
                      </FormField>
                    ) : (
                      <Field
                        className="gap-1.5"
                        data-disabled={isBundle || undefined}
                        data-invalid={Boolean(formErrors.initialStock)}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <FieldLabel htmlFor="initial-stock">
                            Initial stock
                            {selectedItemType === 'finished_good' && (
                              <span className="text-[var(--status-danger)]">
                                {' '}
                                *
                              </span>
                            )}
                          </FieldLabel>
                          {selectedItemType === 'finished_good' && (
                            <TooltipProvider>
                              <Tooltip>
                                <TooltipTrigger
                                  type="button"
                                  aria-label="Why finished goods need initial stock"
                                  className="inline-flex size-6 shrink-0 items-center justify-center rounded-full text-[var(--muted)] transition hover:text-[var(--primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
                                >
                                  <CircleAlert aria-hidden="true" size={15} />
                                </TooltipTrigger>
                                <TooltipContent>
                                  Finished goods require an initial stock value
                                  when created.
                                </TooltipContent>
                              </Tooltip>
                            </TooltipProvider>
                          )}
                        </div>
                        <Controller
                          name="initialStock"
                          control={control}
                          render={({ field }) => (
                            <input
                              id="initial-stock"
                              type="number"
                              min={0}
                              step={1}
                              value={field.value ?? ''}
                              disabled={isBundle}
                              aria-invalid={Boolean(formErrors.initialStock)}
                              onChange={(event) => {
                                const value =
                                  event.target.value === ''
                                    ? undefined
                                    : Number(event.target.value);
                                field.onChange(value);
                                if (value !== undefined) {
                                  clearErrors('initialStock');
                                }
                              }}
                              placeholder={
                                isBundle ? 'Not used for bundles' : '0'
                              }
                              className={inputClass(
                                !!formErrors.initialStock,
                                isBundle,
                              )}
                            />
                          )}
                        />
                        {isBundle && (
                          <FieldDescription>
                            Initial stock is not used for bundle items.
                          </FieldDescription>
                        )}
                        {formErrors.initialStock?.message && (
                          <FieldError>
                            {formErrors.initialStock.message}
                          </FieldError>
                        )}
                      </Field>
                    )}

                    {editingId && (
                      <Controller
                        name="isDisabled"
                        control={control}
                        render={({ field }) => (
                          <Field
                            orientation="horizontal"
                            data-item-field="disable"
                            className="items-start"
                          >
                            <Checkbox
                              id="disable-item"
                              name={field.name}
                              aria-label="Disable item"
                              checked={field.value}
                              onBlur={field.onBlur}
                              onCheckedChange={field.onChange}
                            />
                            <FieldContent>
                              <FieldTitle>Disable item</FieldTitle>
                              <FieldDescription className="flex items-center gap-1.5">
                                <CircleAlert
                                  aria-hidden="true"
                                  className="shrink-0"
                                  size={14}
                                />
                                Marks this item as inactive.
                              </FieldDescription>
                            </FieldContent>
                          </Field>
                        )}
                      />
                    )}
                  </div>

                  {!isBundle && (
                    <Controller
                      name="isMaintainStock"
                      control={control}
                      render={({ field }) => (
                        <Field
                          orientation="horizontal"
                          className="items-start rounded-xl border border-[var(--border)] bg-[var(--surface-muted)]/40 p-3"
                        >
                          <Checkbox
                            id="maintain-stock"
                            name={field.name}
                            aria-label="Maintain stock"
                            checked={field.value}
                            onBlur={field.onBlur}
                            onCheckedChange={field.onChange}
                          />
                          <FieldContent>
                            <FieldTitle>Maintain stock</FieldTitle>
                            <FieldDescription>
                              Track on-hand inventory for this item.
                            </FieldDescription>
                          </FieldContent>
                        </Field>
                      )}
                    />
                  )}
                </FieldGroup>
              </section>
            </div>
            <div className="flex shrink-0 justify-end gap-2 border-t border-[var(--border)] px-4 py-3">
              <AppButton
                variant="secondary"
                onClick={closeForm}
                disabled={isSaving || isUploadingImage}
              >
                Cancel
              </AppButton>
              <AppButton
                variant="primary"
                type="submit"
                disabled={
                  isSaving ||
                  isUploadingImage ||
                  (Boolean(editingId) && !isFormDirty)
                }
              >
                <Save size={14} />
                <span className="ml-2">
                  {isSaving
                    ? 'Saving…'
                    : isUploadingImage
                      ? 'Uploading image…'
                      : editingId
                        ? 'Save changes'
                        : 'Create item'}
                </span>
              </AppButton>
            </div>
          </form>
        </DrawerContent>
      </Drawer>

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
      <ItemDetailDrawer
        item={detailItem}
        open={detailOpen}
        onOpenChange={setDetailOpen}
        onEdit={(item) => void openEdit(item)}
        onToggleStatus={(item) => void handleToggleItemStatus(item)}
        isUpdatingStatus={updateProductMutation.isPending}
        onViewFull={(item) => {
          setDetailOpen(false);
          navigate(`/products/${item.id}`);
        }}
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

// ---------------------------------------------------------------------------
// Sub-components
// ---------------------------------------------------------------------------

function inputClass(hasError: boolean, disabled = false) {
  const borderClass = hasError
    ? 'border-[var(--status-danger)]'
    : 'border-[var(--border)]';
  const interactionClass = disabled
    ? 'cursor-not-allowed opacity-60'
    : hasError
      ? 'transition focus:ring-2 focus:border-[var(--status-danger)] focus:ring-[var(--status-danger)]/15'
      : 'transition focus:ring-2 focus:border-[var(--accent)] focus:ring-[var(--accent)]/15';

  return `w-full rounded-[12px] border bg-[var(--surface-muted)] px-4 py-3 text-sm outline-none ${borderClass} ${interactionClass}`;
}

function selectClass() {
  return 'w-full rounded-[12px] bg-[var(--surface-muted)]';
}
