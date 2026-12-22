import type { ApiStoreRole, ApiUserRole, ApiUserStatus } from '@/types/api';

export type StoreRole = ApiStoreRole;

export const STORE_MEMBER_ROLE_OPTIONS: ReadonlyArray<{
  label: string;
  value: StoreRole;
}> = [
  { label: 'Cashier', value: 'cashier' },
  { label: 'Admin', value: 'admin' },
];

export type StoreMember = ApiStoreMember & {
  createdAt: string;
  updatedAt: string;
  user: {
    id: string;
    username: string;
    email: string;
    role: ApiUserRole;
    status: ApiUserStatus;
    lastLogin: string | null;
  };
};

/** Shape of a single store returned by GET /api/v1/store/my-store */
export type ApiStore = {
  id: string;
  name: string;
  imageFileId?: string | null;
  imageUrl?: string | null;
  address?: string | null;
  phone?: string | null;
  status?: string;
  updatedBy?: string | null;
  createdAt: string;
  updatedAt: string;
  deletedAt?: string | null;
  createdBy?: string | null;
  storeMember: ApiStoreMember[];
  creator?: {
    email: string;
    id: string;
    lastLogin: string | null;
    role: string;
    status: string;
    username: string;
  } | null;
};

export type ApiStoreMember = {
  id: string;
  isDefault: boolean | null;
  role: StoreRole;
  storeId: string;
  userId: string;
  status: 'active' | 'inactive';
};

/** GET /api/v1/store/my-store — paginated response */
export type MyStoreResponse = {
  count: number;
  rows: ApiStore[];
};

export type StoreMemberListResponse = {
  count: number;
  rows: StoreMember[];
};

export type AssignStoreMemberDto = {
  userId: string;
  role: StoreRole;
};

export type EditStoreMemberDto = {
  userId: string;
  role: StoreRole;
};

export type DisableStoreMemberDto = {
  userId: string;
};

/** POST /api/v1/store — request body */
export type CreateStoreDto = {
  name: string;
  imageFileId?: string | null;
  imageUrl?: string;
  address?: string;
  phone?: string;
};

export type UpdateStoreDto = {
  name?: string;
  imageFileId?: string | null;
  address?: string;
  phone?: string;
};

export type StoreSettings = {
  id: string;
  storeId: string;
  requireClosingStockCount: boolean;
  requireOpeningCash: boolean;
  waSelforderEnabled: boolean;
  allowNegativeStock: boolean;
  lowStockThreshold: number | boolean;
  createdAt: string;
  updatedAt: string;
};

export type StoreSettingsMutationDto = {
  requireClosingStockCount: boolean;
  requireOpeningCash: boolean;
  waSelforderEnabled: boolean;
  allowNegativeStock: boolean;
  lowStockThreshold: number;
};
