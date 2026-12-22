import type { Table as TanStackTable } from '@tanstack/react-table';
import { TablePagination } from '@/components/ui/table-pagination';
import type { StoreMember } from '@/lib/stores/store-types';

type UsersPaginationProps = {
  table: TanStackTable<StoreMember>;
};

export function UsersPagination({ table }: UsersPaginationProps) {
  return (
    <TablePagination
      table={table}
      pageSizeOptions={[10, 25, 50]}
      itemLabel="member"
      itemLabelPlural="members"
    />
  );
}
