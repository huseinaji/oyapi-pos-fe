import { productsApi } from '@/lib/product/products-api';
import type {
  ApiItem,
  CreateItemDto,
  ItemFilters,
  SellableItemResponse,
  UpdateItemDto,
} from '@/lib/product/product-types';
import type { Product } from '@/types/inde';
import { useMemo } from 'react';
import {
  useMutation,
  useQuery,
  useQueryClient,
  type QueryClient,
} from '@tanstack/react-query';
import { useMeQuery } from '@/lib/auth/auth-store';
import { useItemCategoriesQuery } from '@/lib/product/item-categories-store';

export const productQueryKeys = {
  all: ['products'] as const,
  sellableItems: (storeId?: string) =>
    [...productQueryKeys.all, 'sellable-items', storeId] as const,
  list: (storeId?: string, filters: ItemFilters = {}) =>
    [...productQueryKeys.all, 'list', storeId, filters] as const,
  availableCashierSession: (storeId?: string, filters: ItemFilters = {}) =>
    [...productQueryKeys.all, 'available-cashier-session', storeId, filters] as const,
  pages: (storeId?: string) =>
    [...productQueryKeys.all, 'page', storeId] as const,
  page: (
    storeId: string | undefined,
    page: number,
    limit: number,
    filters: ItemFilters,
  ) => [...productQueryKeys.pages(storeId), page, limit, filters] as const,
};

function invalidateProductQueries(queryClient: QueryClient, storeId?: string) {
  const queryKeys = [
    productQueryKeys.list(storeId),
    productQueryKeys.pages(storeId),
    productQueryKeys.sellableItems(storeId),
  ];

  for (const queryKey of queryKeys) {
    void queryClient.invalidateQueries({ queryKey });
  }
}

export function useProductsQuery(filters: ItemFilters = {}) {
  const storeId = useMeQuery().data?.store?.storeId;
  return useQuery({
    queryKey: productQueryKeys.list(storeId, filters),
    queryFn: () => productsApi.list(storeId!, filters),
    enabled: Boolean(storeId),
  });
}

export function useAvailableCashierSessionItemQuery() {
  const storeId = useMeQuery().data?.store?.storeId;
  return useQuery({
    queryKey: productQueryKeys.availableCashierSession(storeId),
    queryFn: () => productsApi.availableCashierSessionItem(storeId!),
    enabled: Boolean(storeId),
  })
}

export function useProductsPageQuery(
  page: number,
  limit: number,
  filters: ItemFilters = {},
) {
  const storeId = useMeQuery().data?.store?.storeId;
  return useQuery({
    queryKey: productQueryKeys.page(storeId, page, limit, filters),
    queryFn: () => productsApi.listPage(storeId!, page, limit, filters),
    enabled: Boolean(storeId),
  });
}

export function useCreateProductMutation() {
  const queryClient = useQueryClient();
  const storeId = useMeQuery().data?.store?.storeId;

  return useMutation({
    mutationFn: (body: CreateItemDto) => {
      if (!storeId) throw new Error('Select a store before creating products.');
      return productsApi.create(storeId, body);
    },
    onSuccess: () => invalidateProductQueries(queryClient, storeId),
  });
}

export function useUpdateProductMutation() {
  const queryClient = useQueryClient();
  const storeId = useMeQuery().data?.store?.storeId;

  return useMutation({
    mutationFn: ({ id, body }: { id: string; body: UpdateItemDto }) => {
      if (!storeId) throw new Error('Select a store before updating products.');
      return productsApi.update(storeId, id, body);
    },
    onSuccess: () => invalidateProductQueries(queryClient, storeId),
  });
}

export function useDeleteProductMutation() {
  const queryClient = useQueryClient();
  const storeId = useMeQuery().data?.store?.storeId;

  return useMutation({
    mutationFn: (id: string) => {
      if (!storeId) throw new Error('Select a store before deleting products.');
      return productsApi.remove(storeId, id);
    },
    onSuccess: () => invalidateProductQueries(queryClient, storeId),
  });
}

export const mapProduct = (item: ApiItem): Product => ({
  id: item.id,
  name: item.name,
  imageFileId: item.imageFileId,
  imageUrl: item.imageUrl,
  category: item.category?.name ?? '',
  categoryId: item.categoryId ?? undefined,
  price: item.sellingPrice,
  stock: item.bin
    ? Math.max(0, item.bin.actualQty - (item.bin.reservedQty ?? 0))
    : 0,
  description: item.description ?? '',
  uom: item.uom,
});

const mapSellableProduct = (
  item: SellableItemResponse,
  category?: { name: string },
): Product => ({
  id: item.id,
  name: item.name,
  imageFileId: item.imageFileId,
  imageUrl: item.imageUrl,
  category: category?.name ?? '',
  categoryId: item.categoryId ?? undefined,
  price: item.sellingPrice,
  stock: item.availableQty,
  description: item.description ?? '',
  uom: item.uom,
});

export function usePosProductsQuery() {
  const storeId = useMeQuery().data?.store?.storeId;
  const categoriesQuery = useItemCategoriesQuery();
  const query = useQuery({
    queryKey: productQueryKeys.sellableItems(storeId),
    queryFn: () => productsApi.listSellableItems(storeId!),
    enabled: Boolean(storeId),
    refetchOnWindowFocus: true,
  });
  const categoryNames = useMemo(
    () =>
      new Map(
        (categoriesQuery.data?.rows ?? []).map((category) => [
          category.id,
          category.name,
        ]),
      ),
    [categoriesQuery.data?.rows],
  );
  const products = useMemo(
    () =>
      query.data?.map((item) =>
        mapSellableProduct(
          item,
          item.categoryId
            ? { name: categoryNames.get(item.categoryId) ?? '' }
            : undefined,
        ),
      ) ?? [],
    [categoryNames, query.data],
  );

  return {
    ...query,
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error,
    refetch: () => Promise.all([query.refetch(), categoriesQuery.refetch()]),
    data: products,
  };
}
