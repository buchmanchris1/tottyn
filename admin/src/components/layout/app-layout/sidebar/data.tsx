import {
  IoGrid as LayoutGridIcon,
  IoMail as MailIcon,
  IoSearch as SearchIcon,
  IoSend as SendIcon,
  IoPersonCircle as UserCircleIcon,
  IoPeople as UsersIcon,
  IoSettings as SettingsIcon,
} from "react-icons/io5";
import type { NavItem } from "./types";

export const navItems: NavItem[] = [
  {
    icon: <LayoutGridIcon size={20} className="size-6" />,
    key: "dashboard",
    path: "/",
  },
  {
    icon: <UsersIcon className="size-6" />,
    key: "leads",
    path: "/leads",
  },
  {
    icon: <SearchIcon size={20} className="size-6" />,
    key: "scraper",
    path: "/scraper",
  },
  {
    icon: <MailIcon className="size-6" />,
    key: "mailers",
    subItems: [{ key: "mailboxMailer", path: "/mailers/mailbox" }],
  },
  {
    icon: <SendIcon size={20} className="size-6" />,
    key: "bmailers",
    subItems: [{ key: "mailboxBMailer", path: "/bmailers/mailbox" }],
  },
  {
    icon: <UserCircleIcon className="size-6" />,
    key: "mailProfiles",
    path: "/mail-profiles",
  },
  {
    icon: <SettingsIcon className="size-6" />,
    key: "developer",
    subItems: [
      { key: "mailInfrastructure", path: "/developer/mail-infrastructure" },
      { key: "userManagement", path: "/developer/user-management" },
      { key: "systemOperations", path: "/developer/system-operations" },
      { key: "accessActivity", path: "/developer/access-activity" },
    ],
  },
];
