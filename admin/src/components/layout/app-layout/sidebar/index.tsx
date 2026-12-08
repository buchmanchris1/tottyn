"use client";

import { Sidebar, SidebarContent, useSidebar } from "@/components/ui/sidebar";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { navItems } from "./data";
import AppSidebarHeader from "./sidebar-header";
import SidebarNavGroup from "./sidebar-nav-group";

function findMatchingSubmenu(pathname: string) {
  return navItems.findIndex((item) =>
    item.subItems?.some((subItem) => subItem.path === pathname),
  );
}

export default function AppSidebar() {
  const { open, setOpen, isMobile } = useSidebar();
  const pathname = usePathname();

  const showContent = open || isMobile;

  const [openSubmenu, setOpenSubmenu] = useState(() =>
    findMatchingSubmenu(pathname),
  );

  const [prevPathname, setPrevPathname] = useState(pathname);
  if (prevPathname !== pathname) {
    setPrevPathname(pathname);
    setOpenSubmenu(findMatchingSubmenu(pathname));
  }

  const handleSubmenuToggle = (index: number) => {
    if (!showContent) {
      setOpenSubmenu(index);
      setOpen(true);
      return;
    }
    setOpenSubmenu((current) => (current === index ? -1 : index));
  };

  return (
    <Sidebar side="left" collapsible="icon">
      <AppSidebarHeader showContent={showContent} />

      <SidebarContent className="overflow-y-auto px-5 duration-300 ease-linear">
        <nav className="mb-6">
          <SidebarNavGroup
            items={navItems}
            openSubmenu={openSubmenu}
            showContent={showContent}
            pathname={pathname}
            onToggleSubmenu={handleSubmenuToggle}
          />
        </nav>
      </SidebarContent>
    </Sidebar>
  );
}
