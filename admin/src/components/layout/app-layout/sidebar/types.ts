import type { sidebarLabels } from "@/utils/ui-labels";
import type { AppRole } from "@/utils/auth-server";
import React from "react";

export interface SubItem {
  key: keyof typeof sidebarLabels;
  path: string;
  pro?: boolean;
  new?: boolean;
  target?: string;
}

export interface NavItem {
  key: keyof typeof sidebarLabels;
  icon: React.ReactNode;
  path?: string;
  new?: boolean;
  target?: string;
  subItems?: SubItem[];
  roles?: readonly AppRole[];
}
