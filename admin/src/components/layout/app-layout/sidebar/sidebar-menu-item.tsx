"use client";

import { sidebarLabels } from "@/utils/ui-labels";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { SidebarMenuItem as UiSidebarMenuItem } from "@/components/ui/sidebar";
import Link from "next/link";
import { IoChevronDown as ChevronDownIcon } from "react-icons/io5";
import { cn } from "@/utils";
import SidebarSubmenuItem from "./sidebar-submenu-item";
import { NavItem } from "./types";

interface SidebarMenuItemProps {
  nav: NavItem;
  isOpen: boolean;
  showContent: boolean;
  pathname: string;
  onToggle: () => void;
}

export default function SidebarMenuItem({
  nav,
  isOpen,
  showContent,
  pathname,
  onToggle,
}: SidebarMenuItemProps) {
  const hasSubItems = Boolean(nav.subItems?.length);
  const hasActiveChild = Boolean(
    nav.subItems?.some((subItem) => subItem.path === pathname),
  );
  const isDirectActive = Boolean(nav.path && nav.path === pathname);
  const isItemActive = hasSubItems ? isOpen || hasActiveChild : isDirectActive;
  const isPanelOpen = showContent && isOpen;

  return (
    <UiSidebarMenuItem>
      {hasSubItems ? (
        <Collapsible open={isPanelOpen} onOpenChange={onToggle}>
          <CollapsibleTrigger
            aria-label={showContent ? undefined : sidebarLabels[nav.key]}
            className={cn(
              "group menu-item cursor-pointer",
              isItemActive ? "menu-item-active" : "menu-item-inactive",
              !showContent ? "lg:justify-center" : "lg:justify-start",
            )}
          >
            <span>{nav.icon}</span>
            {showContent && (
              <span className="menu-item-text">{sidebarLabels[nav.key]}</span>
            )}
            {nav.new && showContent && (
              <span
                className={cn(
                  "absolute inset-e-10 ms-auto menu-dropdown-badge",
                  isItemActive
                    ? "menu-dropdown-badge-active"
                    : "menu-dropdown-badge-inactive",
                )}
              >
                {"new"}
              </span>
            )}
            {showContent && (
              <ChevronDownIcon
                size={20}
                className={cn(
                  "ms-auto h-5 w-5 transition-transform duration-200",
                  isOpen && "rotate-180",
                )}
              />
            )}
          </CollapsibleTrigger>
          <CollapsibleContent>
            <ul className="ms-9 mt-2 space-y-1">
              {nav.subItems?.map((subItem) => (
                <SidebarSubmenuItem
                  key={subItem.key}
                  subItem={subItem}
                  isActive={subItem.path === pathname}
                />
              ))}
            </ul>
          </CollapsibleContent>
        </Collapsible>
      ) : (
        nav.path && (
          <Link
            href={nav.path}
            target={nav.target}
            aria-current={isDirectActive ? "page" : undefined}
            className={cn(
              "group menu-item",
              isItemActive ? "menu-item-active" : "menu-item-inactive",
              !showContent ? "lg:justify-center" : "lg:justify-start",
            )}
          >
            <span>{nav.icon}</span>
            {showContent && (
              <span className="menu-item-text">{sidebarLabels[nav.key]}</span>
            )}
          </Link>
        )
      )}
    </UiSidebarMenuItem>
  );
}
