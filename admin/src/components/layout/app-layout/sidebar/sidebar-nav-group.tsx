"use client";

import { SidebarGroup, SidebarMenu } from "@/components/ui/sidebar";
import SidebarMenuItem from "./sidebar-menu-item";
import { NavItem } from "./types";

interface SidebarNavGroupProps {
  items: NavItem[];
  openSubmenu: number;
  showContent: boolean;
  pathname: string;
  onToggleSubmenu: (index: number) => void;
}

export default function SidebarNavGroup({
  items,
  openSubmenu,
  showContent,
  pathname,
  onToggleSubmenu,
}: SidebarNavGroupProps) {
  return (
    <SidebarGroup className="p-0">
      <SidebarMenu className="gap-3">
        {items.map((nav, index) => (
          <SidebarMenuItem
            key={nav.key}
            nav={nav}
            isOpen={openSubmenu === index}
            showContent={showContent}
            pathname={pathname}
            onToggle={() => onToggleSubmenu(index)}
          />
        ))}
      </SidebarMenu>
    </SidebarGroup>
  );
}
