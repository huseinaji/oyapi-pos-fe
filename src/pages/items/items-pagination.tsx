import type {
  PaginationState,
  Table as TanStackTable,
} from '@tanstack/react-table';
import { TablePagination } from '@/components/ui/table-pagination';
import type { ApiItem } from '@/lib/product/product-types';

type ItemsPaginationProps = {
  desktopTable: TanStackTable<ApiItem>;
  mobileTable: TanStackTable<ApiItem>;
  pagination: PaginationState;
  totalItems: number;
  onPageChange: (pageIndex: number) => void;
  onPageSizeChange: (pageSize: number) => void;
};

export function ItemsPagination({
  desktopTable,
  mobileTable,
  pagination,
  totalItems,
  onPageChange,
  onPageSizeChange,
}: ItemsPaginationProps) {
  return (
    <>
      <div className="hidden md:block">
        <TablePagination
          table={desktopTable}
          pagination={pagination}
          totalItems={totalItems}
          onPageChange={onPageChange}
          onPageSizeChange={onPageSizeChange}
          itemLabel="item"
          itemLabelPlural="items"
        />
      </div>
      <div className="md:hidden">
        <TablePagination
          table={mobileTable}
          pagination={pagination}
          totalItems={totalItems}
          onPageChange={onPageChange}
          onPageSizeChange={onPageSizeChange}
          itemLabel="item"
          itemLabelPlural="items"
        />
      </div>
    </>
  );
}
