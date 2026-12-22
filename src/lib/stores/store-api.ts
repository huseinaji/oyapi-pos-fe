import { Api } from '@/lib/api/index';
import type {
  ApiStore,
  AssignStoreMemberDto,
  CreateStoreDto,
  DisableStoreMemberDto,
  EditStoreMemberDto,
  MyStoreResponse,
  StoreMemberListResponse,
  StoreSettings,
  StoreSettingsMutationDto,
  UpdateStoreDto,
} from './store-types';

export const StoreApi = {
  myStores: () =>
    Api.get<MyStoreResponse>('/api/v1/store/my-store').then(
      (response) => response.data,
    ),
  select: (id: string) =>
    Api.post<void>(`/api/v1/store/${encodeURIComponent(id)}/select`).then(
      (response) => response.data,
    ),
  getById: (id: string) =>
    Api.get<ApiStore>(`/api/v1/store/${encodeURIComponent(id)}`).then(
      (response) => response.data,
    ),
  update: (id: string, body: UpdateStoreDto) =>
    Api.patch<ApiStore>(`/api/v1/store/${encodeURIComponent(id)}`, body).then(
      (response) => response.data,
    ),
  getSettings: (storeId: string) =>
    Api.get<StoreSettings>(
      `/api/v1/store/${encodeURIComponent(storeId)}/store-settings`,
    ).then((response) => response.data),
  updateSettings: (storeId: string, body: StoreSettingsMutationDto) =>
    Api.patch<StoreSettings>(
      `/api/v1/store/${encodeURIComponent(storeId)}/store-settings`,
      body,
    ).then((response) => response.data),
  members: (storeId: string) =>
    Api.get<StoreMemberListResponse>(
      `/api/v1/store/${encodeURIComponent(storeId)}/members`,
    ).then((response) => response.data),
  assignMember: (storeId: string, body: AssignStoreMemberDto) =>
    Api.post<void>(
      `/api/v1/store/${encodeURIComponent(storeId)}/assign`,
      body,
    ).then((response) => response.data),
  editMember: (storeId: string, memberId: string, body: EditStoreMemberDto) =>
    Api.patch<void>(
      `/api/v1/store/${encodeURIComponent(storeId)}/members/${encodeURIComponent(memberId)}`,
      body,
    ).then((response) => response.data),
  disableMember: (storeId: string, body: DisableStoreMemberDto) =>
    Api.post<void>(
      `/api/v1/store/${encodeURIComponent(storeId)}/disable`,
      body,
    ).then((response) => response.data),
  create: (body: CreateStoreDto) =>
    Api.post<ApiStore>('/api/v1/store', body).then((m) => m.data),
};
