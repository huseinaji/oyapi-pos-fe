import {
  Controller,
  useFieldArray,
  useFormContext,
  useWatch,
} from 'react-hook-form';
import { toast } from 'sonner';
import type * as React from 'react';
import {
  Boxes,
  Check,
  CircleAlert,
  CircleDollarSign,
  FlaskConical,
  Image as ImageIcon,
  Layers,
  PackageOpen,
  Plus,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import { AppButton } from '@/components/ui/app-button';
import { AppSelect } from '@/components/ui/app-select';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Drawer,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
} from '@/components/ui/drawer';
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
  FieldTitle,
} from '@/components/ui/field';
import { FormField } from '@/components/layout/form-field';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import { ProductImage } from '@/components/shared/product-image';
import type { ApiItem } from '@/lib/product/product-types';
import {
  ITEM_TYPE_OPTIONS,
  ITEM_UOM_OPTIONS,
} from '@/lib/product/product-types';
import { formatRp } from '@/lib/transaction-utils';
import {
  ITEM_TYPE_DESCRIPTIONS,
  formatItemType,
  formatUom,
  inputClass,
  selectClass,
  type ItemForm,
} from './item-form-model';

export type ItemFormDrawerProps = {
  open: boolean;
  editingId: string | null;
  editingItem: ApiItem | null;
  isMobile: boolean;
  isSaving: boolean;
  isUploadingImage: boolean;
  formApiError: string | null;
  categories: Array<{ id: string; name: string }>;
  categoriesLoading: boolean;
  rawMaterialItems: ApiItem[];
  componentItemsLoading: boolean;
  componentItemsError: boolean;
  onClose: () => void;
  onDelete: (item: ApiItem) => void;
  onSubmit: (event: React.FormEvent<HTMLFormElement>) => void;
  onOpenCategory: () => void;
  onImageChange: (event: React.ChangeEvent<HTMLInputElement>) => void;
};

export function ItemFormDrawer(props: ItemFormDrawerProps) {
  const {
    open,
    editingId,
    editingItem,
    isMobile,
    isSaving,
    isUploadingImage,
    formApiError,
    categories,
    categoriesLoading,
    rawMaterialItems,
    componentItemsLoading,
    componentItemsError,
    onClose,
    onDelete,
    onSubmit,
    onOpenCategory,
    onImageChange,
  } = props;
  const {
    register,
    control,
    setValue,
    clearErrors,
    watch,
    formState: { errors: formErrors, isDirty: isFormDirty },
  } = useFormContext<ItemForm>();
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
  const selectedComponents =
    useWatch({ control, name: 'itemComponents' }) ?? [];
  const selectedComponentIds = new Set(
    selectedComponents
      .map(({ componentItemId }) => componentItemId)
      .filter(Boolean),
  );
  const hasEmptyComponent = selectedComponents.some(
    ({ componentItemId }) => !componentItemId,
  );
  const availableComponentCount = rawMaterialItems.filter(
    (item) => !selectedComponentIds.has(item.id),
  ).length;
  const componentAddBlockedMessage = componentItemsLoading
    ? 'Component items are still loading. Try again in a moment.'
    : componentItemsError
      ? 'Could not load bundle items. Reload the catalog, then try again.'
      : rawMaterialItems.length === 0
        ? 'Add a raw material item to the catalog, then try again.'
        : availableComponentCount === 0
          ? 'All available raw material items are already in this bundle. Remove one to add another.'
          : hasEmptyComponent
            ? 'Choose an item in the current row before adding another.'
            : null;
  return (
    <Drawer
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) onClose();
      }}
      swipeDirection={isMobile ? 'down' : 'right'}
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
              onClick={onClose}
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
            void onSubmit(event);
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
                          onChange={onImageChange}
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
                            disabled={categoriesLoading}
                          />
                          <button
                            type="button"
                            onClick={() => onOpenCategory()}
                            className="inline-flex h-7 items-center gap-1 rounded-md px-0 text-xs font-semibold text-[var(--accent-strong)] transition hover:bg-[var(--surface-accent)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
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
                      if (componentAddBlockedMessage) {
                        toast.error('Component not added', {
                          description: componentAddBlockedMessage,
                        });
                        return;
                      }

                      appendComponent({ componentItemId: '', qty: 1 });
                      clearErrors('itemComponents');
                    }}
                    className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border border-[var(--accent)] bg-[var(--card)] px-3 text-xs font-semibold text-[var(--accent-strong)] transition hover:bg-[var(--surface-accent)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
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
                {componentItemsError && (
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
                      const existingComponent =
                        editingItem?.itemComponents?.find(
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
                            !selectedComponentIds.has(item.id),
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
                                    componentItemsLoading
                                      ? 'Loading items…'
                                      : componentItemsError
                                        ? 'Items unavailable'
                                        : componentOptions.length
                                          ? 'Select an item'
                                          : rawMaterialItems.length
                                            ? 'All items added'
                                            : 'No raw material items'
                                  }
                                  options={componentOptions}
                                  disabled={
                                    componentItemsLoading ||
                                    componentOptions.length === 0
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
                  Harga &amp; ketersediaan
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
                    htmlFor="base-price"
                    error={formErrors.basePrice?.message}
                  >
                    <Controller
                      name="basePrice"
                      control={control}
                      render={({ field }) => (
                        <div
                          className={`flex h-10 overflow-hidden rounded-[12px] border bg-[var(--card)] transition focus-within:ring-2 ${
                            formErrors.basePrice
                              ? 'border-[var(--status-danger)] focus-within:ring-[var(--status-danger)]/15'
                              : 'border-[var(--border)] focus-within:border-[var(--accent)] focus-within:ring-[var(--accent)]/15'
                          }`}
                        >
                          <span
                            className={`inline-flex shrink-0 items-center border-r bg-[var(--surface-muted)] px-2.5 text-xs font-medium ${
                              formErrors.basePrice
                                ? 'border-[var(--status-danger)]/30 text-[var(--status-danger)]'
                                : 'border-[var(--border)] text-[var(--muted)]'
                            }`}
                          >
                            Rp
                          </span>
                          <input
                            id="base-price"
                            type="number"
                            min={0}
                            aria-invalid={!!formErrors.basePrice}
                            value={field.value}
                            onChange={(event) =>
                              field.onChange(Number(event.target.value))
                            }
                            placeholder="0"
                            className="min-w-0 flex-1 border-0 bg-transparent px-3 py-0 text-right text-sm tabular-nums text-[var(--primary)] outline-none focus:ring-0"
                          />
                        </div>
                      )}
                    />
                  </FormField>
                  <FormField
                    label="Selling price"
                    htmlFor="selling-price"
                    required
                    error={formErrors.sellingPrice?.message}
                  >
                    <Controller
                      name="sellingPrice"
                      control={control}
                      render={({ field }) => (
                        <div
                          className={`flex h-10 overflow-hidden rounded-[12px] border bg-[var(--card)] transition focus-within:ring-2 ${
                            formErrors.sellingPrice
                              ? 'border-[var(--status-danger)] focus-within:ring-[var(--status-danger)]/15'
                              : 'border-[var(--accent)] focus-within:border-[var(--accent)] focus-within:ring-[var(--accent)]/15'
                          }`}
                        >
                          <span
                            className={`inline-flex shrink-0 items-center border-r px-2.5 text-xs font-medium ${
                              formErrors.sellingPrice
                                ? 'border-[var(--status-danger)]/30 bg-[var(--status-danger)]/5 text-[var(--status-danger)]'
                                : 'border-[var(--accent)]/20 bg-[var(--surface-accent)] text-[var(--accent-strong)]'
                            }`}
                          >
                            Rp
                          </span>
                          <input
                            id="selling-price"
                            type="number"
                            min={0}
                            aria-invalid={!!formErrors.sellingPrice}
                            value={field.value}
                            onChange={(event) =>
                              field.onChange(Number(event.target.value))
                            }
                            placeholder="0"
                            className="min-w-0 flex-1 border-0 bg-transparent px-3 py-0 text-right text-sm font-semibold tabular-nums text-[var(--accent-strong)] outline-none focus:ring-0"
                          />
                        </div>
                      )}
                    />
                  </FormField>
                </FieldGroup>

                <div
                  className={`grid gap-3 ${editingId ? 'grid-cols-2' : 'grid-cols-1'}`}
                >
                  <Field
                    className={editingId ? undefined : 'gap-1.5'}
                    data-disabled={!editingId && isBundle ? true : undefined}
                    data-invalid={
                      !editingId ? Boolean(formErrors.initialStock) : undefined
                    }
                  >
                    <div className="flex items-center gap-2">
                      <FieldLabel htmlFor="initial-stock">
                        Initial stock
                        {!editingId && selectedItemType === 'finished_good' && (
                          <span className="text-[var(--status-danger)]">
                            {' '}
                            *
                          </span>
                        )}
                      </FieldLabel>
                      <Popover>
                        <PopoverTrigger
                          render={
                            <button
                              type="button"
                              aria-label="Informasi stok awal"
                              className="inline-flex size-6 shrink-0 items-center justify-center rounded-full text-[var(--muted)] transition hover:text-[var(--primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
                            />
                          }
                        >
                          <CircleAlert aria-hidden="true" size={14} />
                        </PopoverTrigger>
                        <PopoverContent>
                          <p>
                            Hanya digunakan saat buat item baru, kecuali item
                            bundle
                          </p>
                        </PopoverContent>
                      </Popover>
                    </div>
                    {editingId ? (
                      <input
                        id="initial-stock"
                        type="text"
                        disabled
                        value={
                          isBundle
                            ? 'Tidak dipakai untuk item bundle'
                            : maintainStock
                              ? `${editingItem?.bin?.actualQty ?? 0} ${formatUom(editingItem?.uom ?? watch('uom'))}`
                              : 'Stok tidak dilacak'
                        }
                        className={`${inputClass(false, true)} text-right`}
                      />
                    ) : (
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
                              isBundle ? 'Tidak dipakai untuk item bundle' : '0'
                            }
                            className={inputClass(
                              !!formErrors.initialStock,
                              isBundle,
                            )}
                          />
                        )}
                      />
                    )}
                    {!editingId && isBundle && (
                      <FieldDescription>
                        Stok awal tidak digunakan untuk item bundle.
                      </FieldDescription>
                    )}
                    {!editingId && formErrors.initialStock?.message && (
                      <FieldError>{formErrors.initialStock.message}</FieldError>
                    )}
                  </Field>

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
                            <FieldTitle>
                              Disable item
                              <Popover>
                                <PopoverTrigger
                                  render={
                                    <button
                                      type="button"
                                      aria-label="Informasi status item"
                                      className="inline-flex size-6 shrink-0 items-center justify-center rounded-full text-[var(--muted)] transition hover:text-[var(--primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
                                    />
                                  }
                                >
                                  <CircleAlert aria-hidden="true" size={14} />
                                </PopoverTrigger>
                                <PopoverContent>
                                  <p>
                                    Tandai item ini sebagai tidak aktif (tidak
                                    tampil di pos)
                                  </p>
                                </PopoverContent>
                              </Popover>
                            </FieldTitle>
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
                      <Field orientation="horizontal">
                        <Checkbox
                          id="maintain-stock"
                          name={field.name}
                          aria-label="Maintain stock"
                          checked={field.value}
                          onBlur={field.onBlur}
                          onCheckedChange={field.onChange}
                        />
                        <FieldContent>
                          <FieldTitle>
                            Maintain stock
                            <Popover>
                              <PopoverTrigger
                                render={
                                  <button
                                    type="button"
                                    aria-label="Informasi pengelolaan stok"
                                    className="inline-flex size-6 shrink-0 items-center justify-center rounded-full text-[var(--muted)] transition hover:text-[var(--primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
                                  />
                                }
                              >
                                <CircleAlert aria-hidden="true" size={14} />
                              </PopoverTrigger>
                              <PopoverContent>
                                <p>
                                  Catat stock masuk dan keluar untuk item ini.
                                </p>
                              </PopoverContent>
                            </Popover>
                          </FieldTitle>
                        </FieldContent>
                      </Field>
                    )}
                  />
                )}
              </FieldGroup>
            </section>
          </div>
          <div className="flex shrink-0 items-center gap-2 border-t border-[var(--border)] px-4 py-3">
            {isMobile && editingId && editingItem && (
              <button
                type="button"
                aria-label="Delete item"
                onClick={() => onDelete(editingItem)}
                disabled={isSaving || isUploadingImage}
                className="inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-full border border-[var(--status-danger)]/30 bg-[var(--status-danger)]/5 px-3 text-sm font-semibold text-[var(--status-danger)] transition hover:bg-[var(--status-danger)]/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--status-danger)] disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Trash2 aria-hidden="true" size={14} />
                <span>Delete</span>
              </button>
            )}
            <div className="ml-auto flex gap-2">
              <AppButton
                variant="secondary"
                onClick={onClose}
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
          </div>
        </form>
      </DrawerContent>
    </Drawer>
  );
}
