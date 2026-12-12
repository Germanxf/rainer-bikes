import React, { useState } from 'react';
import { MoreHorizontal } from 'lucide-react';
import { BottomSheet } from '../common/BottomSheet';
import { NAV_GROUPS, NAV_ITEMS, type NavItem, type PageId } from './navigation';

interface MobileNavProps {
  currentPage: PageId;
  onSelectPage: (page: PageId) => void;
  lowStockCount: number;
  openOrdersCount: number;
}

interface MobileBadge {
  count: number;
  tone: 'yellow' | 'red';
}

export const MobileNav: React.FC<MobileNavProps> = ({
  currentPage,
  onSelectPage,
  lowStockCount,
  openOrdersCount,
}) => {
  const [isMoreOpen, setIsMoreOpen] = useState(false);

  const primaryItems = NAV_ITEMS.filter((item) => item.primary);
  const secondaryItems = NAV_ITEMS.filter((item) => !item.primary);
  const activeSecondary = secondaryItems.find((item) => item.id === currentPage);
  const isMoreActive = Boolean(activeSecondary);
  const MoreIcon = activeSecondary ? activeSecondary.icon : MoreHorizontal;

  const badgeFor = (item: NavItem): MobileBadge | null => {
    if (item.id === 'work-orders' && openOrdersCount > 0) {
      return { count: openOrdersCount, tone: 'yellow' };
    }
    if (item.id === 'inventory' && lowStockCount > 0) {
      return { count: lowStockCount, tone: 'red' };
    }
    return null;
  };

  const selectPage = (page: PageId) => {
    onSelectPage(page);
    setIsMoreOpen(false);
  };

  return (
    <>
      <nav className="mobile-nav" aria-label="Navegación principal">
        {primaryItems.map((item) => {
          const Icon = item.icon;
          const isActive = currentPage === item.id;
          const badge = badgeFor(item);

          return (
            <button
              key={item.id}
              type="button"
              className={`mobile-nav-item${isActive ? ' is-active' : ''}`}
              onClick={() => selectPage(item.id)}
              aria-current={isActive ? 'page' : undefined}
            >
              <span className="mobile-nav-icon">
                <Icon size={21} />
                {badge && (
                  <span className={`mobile-nav-badge mobile-nav-badge--${badge.tone}`}>
                    {badge.count > 99 ? '99+' : badge.count}
                  </span>
                )}
              </span>
              <span>{item.shortLabel}</span>
            </button>
          );
        })}

        <button
          type="button"
          className={`mobile-nav-item${isMoreActive ? ' is-active' : ''}`}
          onClick={() => setIsMoreOpen(true)}
          aria-expanded={isMoreOpen}
          aria-haspopup="dialog"
        >
          <span className="mobile-nav-icon">
            <MoreIcon size={22} />
          </span>
          <span>{activeSecondary ? activeSecondary.shortLabel : 'Más'}</span>
        </button>
      </nav>

      <BottomSheet
        isOpen={isMoreOpen}
        onClose={() => setIsMoreOpen(false)}
        title="Más módulos"
      >
        {NAV_GROUPS.map((group) => {
          const groupItems = secondaryItems.filter((item) => item.group === group.id);
          if (groupItems.length === 0) return null;

          return (
            <section className="sheet-section" key={group.id} aria-label={group.label}>
              <div className="sheet-section-title">{group.label}</div>
              <div className="sheet-grid">
                {groupItems.map((item) => {
                  const Icon = item.icon;
                  const isActive = currentPage === item.id;
                  const badge = badgeFor(item);

                  return (
                    <button
                      key={item.id}
                      type="button"
                      className={`sheet-item${isActive ? ' is-active' : ''}`}
                      onClick={() => selectPage(item.id)}
                      aria-current={isActive ? 'page' : undefined}
                    >
                      <Icon size={19} />
                      <span>{item.label}</span>
                      {badge && (
                        <span className={`sheet-badge sheet-badge--${badge.tone}`}>{badge.count}</span>
                      )}
                    </button>
                  );
                })}
              </div>
            </section>
          );
        })}
      </BottomSheet>
    </>
  );
};
