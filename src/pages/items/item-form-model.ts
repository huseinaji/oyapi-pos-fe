import { z } from 'zod';
import type {
  ApiItem,
  CreateItemDto,
  ItemBundleComponentDto,
  ItemUom,
  UpdateItemDto,
} from '@/lib/product/product-types';
import {
  ITEM_TYPE_LABELS,
  ITEM_TYPE_OPTIONS,
  ITEM_UOM_LABELS,
  ITEM_UOM_OPTIONS,
  type ItemType,
} from '@/lib/product/product-types';

export const itemSchema = z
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

export type ItemForm = z.infer<typeof itemSchema>;

export const emptyItemForm: ItemForm = {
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

export const ITEM_TYPE_DESCRIPTIONS: Record<ItemType, string> = {
  finished_good: 'Siap dijual',
  raw_material: 'Digunakan dalam resep',
  item_bundle: 'Dijual sebagai paket',
};

export function itemToForm(item: ApiItem): ItemForm {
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
    initialStock: undefined,
    itemComponents: (item.itemComponents ?? []).map(
      ({ componentItemId, qty }) => ({ componentItemId, qty }),
    ),
  };
}

export function formToDto(form: ItemForm): CreateItemDto {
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

export function formToUpdateDto(form: ItemForm): UpdateItemDto {
  const { initialStock: _initialStock, ...updateDto } = formToDto(form);
  return {
    ...updateDto,
    imageFileId: form.imageFileId?.trim() || null,
    status: form.isDisabled ? 'inactive' : 'active',
  };
}

export function formatItemType(type: string): string {
  return ITEM_TYPE_LABELS[type as ItemType] ?? type;
}

export function formatUom(uom: string): string {
  return ITEM_UOM_LABELS[uom as ItemUom] ?? uom.toUpperCase();
}

export function inputClass(hasError: boolean, disabled = false) {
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

export function selectClass() {
  return 'w-full rounded-[12px] bg-[var(--surface-muted)]';
}
