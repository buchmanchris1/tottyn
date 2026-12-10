import {
  IoGrid as LayoutGridIcon,
  IoMail as MailIcon,
  IoSearch as SearchIcon,
  IoSend as SendIcon,
  IoPersonCircle as UserCircleIcon,
  IoPeople as UsersIcon,
  IoServer as ServerIcon,
  IoPersonAdd as AddUserIcon,
  IoSettings as OperationsIcon,
  IoTime as ActivityIcon,
} from "react-icons/io5";
import type { NavItem } from "./types";

export const navItems: NavItem[] = [
  {
    icon: <LayoutGridIcon size={20} className="size-6" />,
    key: "dashboard",
    path: "/",
    roles: ["Admin", "Developer"],
  },
  {
    icon: <UsersIcon className="size-6" />,
    key: "leads",
    path: "/leads",
    roles: ["Admin", "Tester"],
  },
  {
    icon: <SearchIcon size={20} className="size-6" />,
    key: "scrapper",
    path: "/scrapper",
    roles: ["Admin", "Tester"],
  },
  {
    icon: <MailIcon className="size-6" />,
    key: "mailers",
    subItems: [{ key: "mailboxMailer", path: "/mailers/mailbox" }],
    roles: ["Admin", "Tester"],
  },
  {
    icon: <SendIcon size={20} className="size-6" />,
    key: "bmailers",
    subItems: [{ key: "mailboxBMailer", path: "/bmailers/mailbox" }],
    roles: ["Admin", "Tester"],
  },
  {
    icon: <UserCircleIcon className="size-6" />,
    key: "mailProfiles",
    path: "/mail-profiles",
    roles: ["Admin"],
  },
  { icon: <ServerIcon className="size-6" />, key: "mailInfrastructure", path: "/mail-infrastructure", roles: ["Developer"] },
  { icon: <AddUserIcon className="size-6" />, key: "userManagement", path: "/user-management", roles: ["Developer"] },
  { icon: <OperationsIcon className="size-6" />, key: "systemOperations", path: "/system-operations", roles: ["Developer"] },
  { icon: <ActivityIcon className="size-6" />, key: "accessActivity", path: "/access-activity", roles: ["Developer"] },
];
