import type { Table as TanStackTable } from '@tanstack/react-table';
import { TanStackTablePagination } from '@/components/ui/tanstack-table-pagination';
import type { StoreMember } from '@/lib/stores/store-types';

type UsersPaginationProps = {
  table: TanStackTable<StoreMember>;
};

export function UsersPagination({ table }: UsersPaginationProps) {
  return (
    <TanStackTablePagination
      table={table}
      pageSizeOptions={[10, 25, 50]}
      itemLabel="member"
      itemLabelPlural="members"
    />
  );
}
