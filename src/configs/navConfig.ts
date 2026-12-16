import type { ApiStoreRole } from '@/types/api';
import {
  ClipboardCheck,
  ClipboardList,
  LayoutGrid,
  Package2,
  ReceiptText,
  Settings,
  ShoppingCart,
  SlidersHorizontal,
  Store,
  Tags,
  Users,
} from 'lucide-react';

export const navIcons = {
  ClipboardCheck,
  ClipboardList,
  LayoutGrid,
  Package2,
  ReceiptText,
  Settings,
  ShoppingCart,
  SlidersHorizontal,
  Store,
  Tags,
  Users,
};

type IconName = keyof typeof navIcons;

export type MenuLeafSubItem = {
  label: string;
  href: string;
  activePath?: string;
  badge?: string;
  badgeClassName?: string;
  target?: '_blank' | '_self' | '_parent' | '_top';
};

export type MenuGroupSubItem = {
  label: string;
  childItems: MenuLeafSubItem[];
};

export type MenuSubItem = MenuLeafSubItem | MenuGroupSubItem;

export type MenuItem = {
  icon: IconName;
  label: string;
  roles?: ApiStoreRole[];
} & (
  | {
      href: string;
      badge?: string;
      badgeClassName?: string;
      childItems?: never;
      target?: '_blank' | '_self' | '_parent' | '_top';
    }
  | {
      href?: never;
      badge?: string;
      badgeClassName?: string;
      childItems: MenuSubItem[];
    }
);

export type NavItem = {
  groupLabel?: string;
  items: MenuItem[];
};

export const navItems: NavItem[] = [
  {
    groupLabel: 'Overview',
    items: [
      {
        href: '/',
        label: 'Beranda',
        icon: 'LayoutGrid',
        roles: ['admin'],
      },
    ],
  },
  {
    groupLabel: 'Inventory',
    items: [
      {
        href: '/products',
        label: 'Item',
        icon: 'Package2',
      },
      {
        href: '/item-categories',
        label: 'Kategori Item',
        icon: 'Tags',
      },
      {
        href: '/stock-ledger',
        label: 'Kartu Stok',
        icon: 'ClipboardList',
        roles: ['admin'],
      },
      {
        href: '/stock-adjustment',
        label: 'Atur Stok',
        icon: 'SlidersHorizontal',
        roles: ['admin'],
      },
    ],
  },
  {
    groupLabel: 'Penjualan',
    items: [
      {
        href: '/cashier-sessions',
        label: 'Sesi Kasir',
        icon: 'ClipboardCheck',
      },
      { href: '/pos', label: 'POS', icon: 'ShoppingCart' },
      {
        href: '/transactions',
        label: 'Transaksi',
        icon: 'ReceiptText',
      },
      // {
      //   href: '/storefront',
      //   label: 'Storefront',
      //   icon: 'Store',
      //   roles: ['admin'],
      // },
    ],
  },
  {
    groupLabel: 'Administrasi',
    items: [
      {
        href: '/users',
        label: 'Users',
        icon: 'Users',
        roles: ['admin'],
      },
      {
        href: '/setting',
        label: 'Settings',
        icon: 'Settings',
        roles: ['admin'],
      },
    ],
  },
];
