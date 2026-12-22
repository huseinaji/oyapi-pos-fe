import { useState } from 'react';
import { Link, useLocation } from 'react-router';
import {
  ChevronDown,
  ChevronUp,
  LogOut,
  Moon,
  Settings,
  Store,
} from 'lucide-react';
import { navIcons, navItems } from '@/configs/navConfig';
import type {
  MenuItem,
  MenuLeafSubItem,
  MenuSubItem,
  NavItem,
} from '@/configs/navConfig';
import type { AuthUser } from '@/lib/auth/auth-store';
import { useLogoutMutation } from '@/lib/auth/auth-store';
import { useCashierCurrentSessionQuery } from '@/lib/cashier-sessions/cashier-sessions-store';
import { useGetCurrentStoreQuery } from '@/lib/stores/store-store';
import { useSettingsStore } from '@/stores/settings-store';
import { useUIStore } from '@/stores/ui-store';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuCheckboxItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Sidebar as ShadcnSidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
  useSidebar,
} from '@/components/ui/sidebar';

type SidebarProps = {
  currentUser: AuthUser | null;
};

type NavigationContext = {
  pathname: string;
  cashierSessionAvailable: boolean;
  isMobile: boolean;
  setOpenMobile: (open: boolean) => void;
};

function isNavActive(itemHref: string, pathname: string): boolean {
  if (itemHref === '/') return pathname === '/';
  return pathname === itemHref || pathname.startsWith(`${itemHref}/`);
}

function isSubGroup(
  item: MenuSubItem,
): item is Extract<MenuSubItem, { childItems: unknown }> {
  return 'childItems' in item;
}

function isItemActive(item: MenuLeafSubItem, pathname: string): boolean {
  return isNavActive(item.activePath ?? item.href, pathname);
}

function isMenuItemActive(item: MenuItem, pathname: string): boolean {
  if (item.href) return isNavActive(item.href, pathname);
  return (item.childItems ?? []).some((child) =>
    isSubGroup(child)
      ? child.childItems.some((leaf) => isItemActive(leaf, pathname))
      : isItemActive(child, pathname),
  );
}

function NavSubItems({
  items,
  context,
}: {
  items: MenuSubItem[];
  context: NavigationContext;
}) {
  return (
    <SidebarMenuSub>
      {items.map((item) => (
        <SidebarSubItem key={item.label} item={item} context={context} />
      ))}
    </SidebarMenuSub>
  );
}

function SidebarSubItem({
  item,
  context,
}: {
  item: MenuSubItem;
  context: NavigationContext;
}) {
  const [expanded, setExpanded] = useState(
    () =>
      isSubGroup(item) &&
      item.childItems.some((child) => isItemActive(child, context.pathname)),
  );

  if (isSubGroup(item)) {
    const active = item.childItems.some((child) =>
      isItemActive(child, context.pathname),
    );
    return (
      <SidebarMenuSubItem>
        <SidebarMenuSubButton
          render={
            <button
              type="button"
              aria-expanded={expanded}
              onClick={() => setExpanded((value) => !value)}
              className="w-full justify-between data-active:hover:bg-[var(--surface-accent)] data-active:hover:text-[var(--accent)]"
            />
          }
          isActive={active}
        >
          <span>{item.label}</span>
          <ChevronDown
            size={14}
            className={`transition-transform ${expanded ? 'rotate-180' : ''}`}
          />
        </SidebarMenuSubButton>
        {expanded && <NavSubItems items={item.childItems} context={context} />}
      </SidebarMenuSubItem>
    );
  }

  const active = isItemActive(item, context.pathname);
  const disabled = item.href === '/pos' && !context.cashierSessionAvailable;
  return (
    <SidebarMenuSubItem>
      <SidebarMenuSubButton
        render={
          <Link
            to={item.href}
            aria-label={item.label}
            target={item.target}
            aria-disabled={disabled}
            aria-current={active ? 'page' : undefined}
            onClick={(event) => {
              if (disabled) {
                event.preventDefault();
                return;
              }
              if (context.isMobile) context.setOpenMobile(false);
            }}
            title={
              disabled
                ? 'Open or join a cashier session to enable POS'
                : undefined
            }
          />
        }
        isActive={active}
        className={`data-active:hover:bg-[var(--surface-accent)] data-active:hover:text-[var(--accent)] ${
          disabled ? 'cursor-not-allowed opacity-50' : ''
        }`}
      >
        <span>{item.label}</span>
        {item.badge && (
          <span
            className={`ml-auto rounded px-1.5 text-xs ${item.badgeClassName ?? ''}`}
          >
            {item.badge}
          </span>
        )}
      </SidebarMenuSubButton>
    </SidebarMenuSubItem>
  );
}

function SidebarNavItem({
  item,
  context,
}: {
  item: MenuItem;
  context: NavigationContext;
}) {
  const childItems = item.childItems ?? [];
  const [expanded, setExpanded] = useState(() =>
    childItems.some((child) =>
      isSubGroup(child)
        ? child.childItems.some((leaf) => isItemActive(leaf, context.pathname))
        : isItemActive(child, context.pathname),
    ),
  );
  const Icon = navIcons[item.icon];
  const active = isMenuItemActive(item, context.pathname);

  if (item.href) {
    const disabled = item.href === '/pos' && !context.cashierSessionAvailable;
    return (
      <SidebarMenuItem>
        <SidebarMenuButton
          render={
            <Link
              to={item.href}
              aria-label={item.label}
              target={item.target}
              aria-disabled={disabled}
              aria-current={active ? 'page' : undefined}
              onClick={(event) => {
                if (disabled) {
                  event.preventDefault();
                  return;
                }
                if (context.isMobile) context.setOpenMobile(false);
              }}
              title={
                disabled
                  ? 'Open or join a cashier session to enable POS'
                  : undefined
              }
              rel={item.target === '_blank' ? 'noreferrer' : undefined}
            />
          }
          isActive={active}
          tooltip={item.label}
          size="lg"
          className={`gap-3 rounded-2xl px-3 py-3 text-sm [&_svg]:size-[18px] data-active:bg-[var(--canvas-soft)] data-active:text-[var(--muted)] data-active:hover:bg-[var(--surface-accent)] data-active:hover:text-[var(--accent)] ${
            disabled ? 'cursor-not-allowed opacity-50' : ''
          } group-data-[collapsible=icon]:h-10! group-data-[collapsible=icon]:w-10! group-data-[collapsible=icon]:gap-0 group-data-[collapsible=icon]:justify-center`}
        >
          <Icon size={18} aria-hidden="true" />
          <span className="group-data-[collapsible=icon]:hidden">
            {item.label}
          </span>
        </SidebarMenuButton>
        {item.badge && (
          <SidebarMenuBadge className={item.badgeClassName}>
            {item.badge}
          </SidebarMenuBadge>
        )}
      </SidebarMenuItem>
    );
  }

  return (
    <SidebarMenuItem>
      <SidebarMenuButton
        render={
          <button
            type="button"
            aria-expanded={expanded}
            onClick={() => setExpanded((value) => !value)}
          />
        }
        isActive={active}
        tooltip={item.label}
        size="lg"
        className="gap-3 rounded-2xl px-3 py-3 text-sm [&_svg]:size-[18px] data-active:bg-[var(--canvas-soft)] data-active:text-[var(--muted)] data-active:hover:bg-[var(--surface-accent)] data-active:hover:text-[var(--accent)] group-data-[collapsible=icon]:h-10! group-data-[collapsible=icon]:w-10! group-data-[collapsible=icon]:gap-0 group-data-[collapsible=icon]:justify-center"
      >
        <Icon size={18} aria-hidden="true" />
        <span className="group-data-[collapsible=icon]:hidden">
          {item.label}
        </span>
        <ChevronDown
          size={14}
          className={`ml-auto transition-transform ${expanded ? 'rotate-180' : ''}`}
        />
      </SidebarMenuButton>
      {expanded && <NavSubItems items={childItems} context={context} />}
    </SidebarMenuItem>
  );
}

function visibleNavGroups(groups: NavItem[], currentUser: AuthUser | null) {
  return groups
    .map((group) => ({
      ...group,
      items: group.items.filter(
        (item) =>
          !item.roles ||
          Boolean(
            currentUser?.store && item.roles.includes(currentUser.store.role),
          ),
      ),
    }))
    .filter((group) => group.items.length > 0);
}

function ProfileAvatar({ username }: { username: string }) {
  const initials = username
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0])
    .join('')
    .toUpperCase();

  return (
    <span
      aria-hidden="true"
      className="relative inline-flex size-10 shrink-0 items-center justify-center rounded-full bg-[var(--accent)]/20 text-sm font-semibold text-[var(--accent)]"
    >
      {initials}
      <span className="absolute right-0 bottom-0 size-2.5 rounded-full border-2 border-[var(--card)] bg-[var(--status-success)]" />
    </span>
  );
}

export default function Sidebar({ currentUser }: SidebarProps) {
  const { pathname } = useLocation();
  const { isMobile, setOpenMobile, state } = useSidebar();
  const iconOnly = !isMobile && state === 'collapsed';
  const { settings } = useSettingsStore();
  const theme = useUIStore((state) => state.theme);
  const setTheme = useUIStore((state) => state.setTheme);
  const logoutMutation = useLogoutMutation();
  const storeQuery = useGetCurrentStoreQuery();
  const cashierCurrentSessionQuery = useCashierCurrentSessionQuery(
    currentUser?.store?.storeId,
  );
  const storeCode = storeQuery.data?.id ?? currentUser?.store?.storeId;
  const cashierSessionAvailable =
    cashierCurrentSessionQuery.data?.status === 'OPEN';
  const [collapsedNavGroups, setCollapsedNavGroups] = useState<string[]>([]);
  const groups = visibleNavGroups(navItems, currentUser);
  const context = {
    pathname,
    cashierSessionAvailable,
    isMobile,
    setOpenMobile,
  };
  const closeMobileSidebar = () => {
    if (isMobile) setOpenMobile(false);
  };
  const logout = () => {
    void logoutMutation.mutateAsync();
  };

  const toggleNavGroup = (group: string) => {
    setCollapsedNavGroups((current) =>
      current.includes(group)
        ? current.filter((collapsedGroup) => collapsedGroup !== group)
        : [...current, group],
    );
  };

  return (
    <ShadcnSidebar
      collapsible="icon"
      className="border-r-[0.5px] border-r-[var(--border)] text-[var(--muted)] [&_[data-sidebar=sidebar]]:bg-[var(--card)]"
    >
      <SidebarHeader className="flex-row items-center gap-2 p-4 group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:border-b group-data-[collapsible=icon]:border-[var(--border)] group-data-[collapsible=icon]:p-2">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-[var(--accent)]/15 group-data-[collapsible=icon]:h-8 group-data-[collapsible=icon]:w-8">
            {settings.logoUrl ? (
              <img
                src={settings.logoUrl}
                alt={storeQuery.data?.name ?? 'Store logo'}
                className="h-full w-full object-contain p-1"
              />
            ) : (
              <img
                src="/Asset-3svg.svg"
                alt="Oyapi"
                className="h-full w-full object-contain"
              />
            )}
          </div>
          <div className="min-w-0 group-data-[collapsible=icon]:hidden">
            <p className="truncate text-sm font-semibold">
              {storeQuery.data?.name ?? 'POS Studio'}
            </p>
            <p
              className="truncate text-xs text-[var(--muted)]"
              title={storeCode ? `${storeCode} · POS` : 'POS'}
            >
              {storeCode ? `${storeCode} · POS` : 'POS'}
            </p>
          </div>
        </div>
      </SidebarHeader>

      <SidebarContent className="px-2">
        {groups.map((group, index) => {
          const groupLabel = group.groupLabel ?? `Navigation ${index + 1}`;
          const groupCollapsed = collapsedNavGroups.includes(groupLabel);

          return (
            <SidebarGroup
              key={groupLabel}
              className="py-1 group-data-[collapsible=icon]:px-1!"
            >
              <SidebarGroupLabel
                render={
                  <button
                    type="button"
                    onClick={() => toggleNavGroup(groupLabel)}
                    aria-label={`Toggle ${groupLabel} navigation`}
                    aria-expanded={!groupCollapsed}
                    className="flex w-full items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-[var(--muted)] transition-colors hover:bg-[var(--surface-accent)] hover:text-[var(--accent)]"
                  />
                }
              >
                <span>{groupLabel}</span>
                <ChevronDown
                  size={14}
                  className={`transition-transform ${
                    groupCollapsed ? '-rotate-90' : ''
                  }`}
                />
              </SidebarGroupLabel>
              {(!groupCollapsed || iconOnly) && (
                <SidebarGroupContent>
                  <SidebarMenu className="group-data-[collapsible=icon]:gap-1">
                    {group.items.map((item) => (
                      <SidebarNavItem
                        key={item.href ?? item.label}
                        item={item}
                        context={context}
                      />
                    ))}
                  </SidebarMenu>
                </SidebarGroupContent>
              )}
              {index < groups.length - 1 && (
                <div
                  aria-hidden="true"
                  role="separator"
                  aria-orientation="horizontal"
                  data-sidebar="rail-divider"
                  className="mx-auto my-2 hidden h-px w-8 bg-[var(--border)] group-data-[collapsible=icon]:block"
                />
              )}
            </SidebarGroup>
          );
        })}
      </SidebarContent>

      {currentUser && (
        <SidebarFooter className="border-t border-[var(--border)] p-3 group-data-[collapsible=icon]:p-2">
          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <button
                  type="button"
                  aria-label="User menu"
                  className="flex h-14 w-full min-w-0 items-center gap-3 rounded-xl border border-transparent px-2 text-left transition hover:border-[var(--border-strong)] hover:bg-[var(--surface-accent)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] group-data-[collapsible=icon]:size-10! group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:p-0!"
                />
              }
            >
              <ProfileAvatar username={currentUser.username} />
              <span className="flex min-w-0 flex-1 flex-col group-data-[collapsible=icon]:hidden">
                <span className="truncate text-sm font-semibold text-[var(--primary)]">
                  {currentUser.username}
                </span>
                <span className="truncate text-xs text-[var(--muted)]">
                  {currentUser.store?.role === 'admin' ? 'Admin' : 'Cashier'}
                </span>
              </span>
              <ChevronUp
                size={16}
                aria-hidden="true"
                className="shrink-0 text-[var(--muted)] group-data-[collapsible=icon]:hidden"
              />
            </DropdownMenuTrigger>
            <DropdownMenuContent
              side="top"
              align="start"
              sideOffset={8}
              className="w-56 max-w-[calc(100vw-1rem)] rounded-2xl border border-[var(--border-strong)] bg-[var(--card)] p-2 text-[var(--foreground)] shadow-lg"
            >
              <DropdownMenuGroup>
                <DropdownMenuLabel className="rounded-xl bg-[var(--surface-muted)] p-3 font-normal">
                  <div className="flex min-w-0 items-center gap-3">
                    <ProfileAvatar username={currentUser.username} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm leading-tight font-semibold text-[var(--foreground)]">
                        {currentUser.username}
                      </p>
                      <p className="mt-1 truncate text-xs leading-tight text-[var(--muted)]">
                        {currentUser.email}
                      </p>
                      <div className="mt-2 inline-flex max-w-full items-center gap-1.5 rounded-lg bg-[var(--card)] px-2 py-1 text-xs text-[var(--foreground)]">
                        <Store size={14} aria-hidden="true" />
                        <span className="min-w-0 truncate">
                          {storeQuery.data?.name ?? 'Store'}
                        </span>
                      </div>
                    </div>
                  </div>
                </DropdownMenuLabel>
              </DropdownMenuGroup>

              {currentUser.store?.role === 'admin' && (
                <>
                  <DropdownMenuSeparator className="my-1.5 h-px bg-[var(--border-strong)]" />
                  <DropdownMenuGroup>
                    <DropdownMenuItem
                      render={
                        <Link to="/setting" onClick={closeMobileSidebar} />
                      }
                      className="min-h-10 gap-3 rounded-lg px-3 py-2 text-sm font-medium text-[var(--foreground)] [&_svg:not([class*='size-'])]:size-4"
                    >
                      <Settings
                        aria-hidden="true"
                        className="text-[var(--accent)]"
                      />
                      <span>User Settings</span>
                    </DropdownMenuItem>
                  </DropdownMenuGroup>
                </>
              )}

              <DropdownMenuItem
                render={
                  <Link to="/select-store" onClick={closeMobileSidebar} />
                }
                className="min-h-10 gap-3 rounded-lg px-3 py-2 text-sm font-medium text-[var(--foreground)] [&_svg:not([class*='size-'])]:size-4"
              >
                <Store aria-hidden="true" className="text-[var(--accent)]" />
                <span>Manage Store</span>
              </DropdownMenuItem>
              <DropdownMenuCheckboxItem
                checked={theme === 'dark'}
                onCheckedChange={(checked) =>
                  setTheme(checked ? 'dark' : 'light')
                }
                aria-label="Dark Mode"
                className="min-h-10 gap-3 rounded-lg py-2 pr-3 pl-3 text-sm font-medium text-[var(--foreground)] [&_svg:not([class*='size-'])]:size-4 [&_[data-slot=dropdown-menu-checkbox-item-indicator]]:hidden"
              >
                <Moon aria-hidden="true" className="text-[var(--accent)]" />
                <span>Dark Mode</span>
                <span
                  aria-hidden="true"
                  className="ml-auto inline-flex h-5 w-9 items-center rounded-full border border-[var(--border-strong)] bg-[var(--canvas-soft)] p-0.5"
                >
                  <span
                    className={`size-3.5 rounded-full transition-[background-color,transform] ${
                      theme === 'dark'
                        ? 'translate-x-4 bg-[var(--accent)]'
                        : 'bg-(--muted)'
                    }`}
                  />
                </span>
              </DropdownMenuCheckboxItem>
              <DropdownMenuSeparator className="my-1.5 h-px bg-(--border-strong)" />
              <DropdownMenuItem
                variant="destructive"
                onClick={logout}
                disabled={logoutMutation.isPending}
                className="min-h-10 gap-3 hover:bg-(--status-danger)/10 rounded-lg px-3 py-2 text-[var(--status-danger)] font-medium"
              >
                <LogOut aria-hidden="true" />
                <span>
                  {logoutMutation.isPending ? 'Logging out…' : 'Logout'}
                </span>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </SidebarFooter>
      )}
    </ShadcnSidebar>
  );
}
