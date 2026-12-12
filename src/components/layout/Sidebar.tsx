import React from 'react';
import { NAV_GROUPS, NAV_ITEMS, type NavItem, type PageId } from './navigation';

export type { PageId } from './navigation';

interface SidebarProps {
  currentPage: PageId;
  onSelectPage: (page: PageId) => void;
  lowStockCount: number;
  openOrdersCount: number;
}

interface NavBadge {
  count: number;
  tone: 'warn' | 'danger';
}

export const Sidebar: React.FC<SidebarProps> = ({
  currentPage,
  onSelectPage,
  lowStockCount,
  openOrdersCount,
}) => {
  const badgeFor = (item: NavItem): NavBadge | null => {
    if (item.id === 'work-orders' && openOrdersCount > 0) {
      return { count: openOrdersCount, tone: 'warn' };
    }
    if (item.id === 'inventory' && lowStockCount > 0) {
      return { count: lowStockCount, tone: 'danger' };
    }
    return null;
  };

  return (
    <aside className="sidebar" aria-label="Navegación principal">
      <div className="sidebar-brand">
        <div className="sidebar-brand-mark">
          <img
            src="./assets/logo.svg"
            alt=""
            onError={(e) => {
              (e.target as HTMLElement).style.display = 'none';
            }}
          />
        </div>
        <div>
          <div className="sidebar-brand-title">
            Rainer <span>Bike's</span>
          </div>
          <div className="sidebar-brand-sub">Taller y punto de venta</div>
        </div>
      </div>

      <nav className="sidebar-nav" aria-label="Módulos del sistema">
        {NAV_GROUPS.map((group) => {
          const groupItems = NAV_ITEMS.filter((item) => item.group === group.id);
          if (groupItems.length === 0) return null;

          return (
            <div className="sidebar-nav-group" key={group.id}>
              <div className="sidebar-nav-group-label">{group.label}</div>
              <div className="sidebar-nav-list">
                {groupItems.map((item) => {
                  const Icon = item.icon;
                  const isActive = currentPage === item.id;
                  const badge = badgeFor(item);

                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onSelectPage(item.id)}
                      className={`sidebar-nav-item${isActive ? ' is-active' : ''}`}
                      aria-current={isActive ? 'page' : undefined}
                      title={item.label}
                    >
                      <Icon size={17} />
                      <span className="sidebar-nav-label">{item.label}</span>
                      {badge ? (
                        <span className={`sidebar-nav-badge sidebar-nav-badge--${badge.tone}`}>
                          {badge.count > 99 ? '99+' : badge.count}
                        </span>
                      ) : (
                        item.hotkey && <span className="sidebar-nav-hotkey">{item.hotkey}</span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </nav>

      <div className="sidebar-footer">
        <div className="sidebar-footer-status">
          <span className="sidebar-footer-dot" aria-hidden="true" />
          <span>Base local activa</span>
        </div>
        <span className="sidebar-footer-currency">USD</span>
      </div>
    </aside>
  );
};
