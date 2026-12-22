import type { ApiUserRole, ApiUserStatus } from '@/types/api';

export type CreatorApiType = {
  id: string;
  username: string;
  email: string;
  role: ApiUserRole;
  status: ApiUserStatus;
};
