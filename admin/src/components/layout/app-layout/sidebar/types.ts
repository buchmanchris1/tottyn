import type { sidebarLabels } from "@/utils/ui-labels";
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
}
