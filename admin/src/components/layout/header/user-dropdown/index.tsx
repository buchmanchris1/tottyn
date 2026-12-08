"use client";

import ProfileAvatar from "@/components/includes/profile/personal-information/profile-avatar";
import { Spinner } from "@/components/ui/spinner";
import { Skeleton } from "@/components/ui/skeleton";
import type { PersonalInfo } from "@/components/includes/profile/personal-information/types";
import { useProfile } from "@/context/profile-context";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown";
import Link from "next/link";
import {
  IoChevronDown as ChevronDownIcon,
  IoSettings as GearIcon,
  IoLogOut as LogOutIcon,
  IoPersonCircle as UserCircleIcon,
} from "react-icons/io5";
import toast from "react-hot-toast";
import { authRequest, finishSignOut } from "@/utils/auth-client";
import { cn } from "@/utils";
import { useState } from "react";

export default function UserDropdown() {
  const { profile } = useProfile();
  return <UserMenu profile={profile} />;
}

export function LoadingUserDropdown() {
  return <UserMenu />;
}

function UserMenu({ profile }: { profile?: PersonalInfo }) {
  const [isOpen, setIsOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  async function logout() {
    setLoggingOut(true);
    try {
      await authRequest("logout", "POST");
      finishSignOut(true);
    } catch (error) {
      toast.error((error as Error).message);
      setLoggingOut(false);
    }
  }

  return (
    <DropdownMenu open={isOpen} onOpenChange={setIsOpen}>
      <DropdownMenuTrigger aria-label={profile ? undefined : "Account details loading"} className="dropdown-toggle flex items-center text-gray-700 dark:text-gray-400">
        {profile ? <ProfileAvatar
          firstName={profile.firstName}
          lastName={profile.lastName}
          variant="header"
        /> : <Skeleton className="me-3 size-11 shrink-0 rounded-lg" />}

        {profile ? <span className="me-1 block text-sm font-medium">{profile.username}</span>
          : <Skeleton className="me-1 h-5 w-10" />}

        <ChevronDownIcon
          size={20}
          className={cn(
            "size-5 duration-200",
            isOpen ? "rotate-180" : "rotate-0",
          )}
        />
      </DropdownMenuTrigger>

      <DropdownMenuContent align="end" sideOffset={12} className="w-65 p-3">
        {profile ? <div className="px-3 py-2">
          <span className="block text-sm font-medium text-gray-700 dark:text-gray-400">
            {profile.firstName} {profile.lastName}
          </span>
          <span className="mt-0.5 block text-xs text-gray-500 dark:text-gray-400">
            {profile.email}
          </span>
        </div> : <div className="px-3 py-2" role="status" aria-label="Loading account details">
          <Skeleton className="h-5 w-38 max-w-full" />
          <Skeleton className="mt-0.5 h-4 w-28 max-w-full" />
        </div>}

        <DropdownMenuSeparator />

        <DropdownMenuItem disabled={!profile} render={profile ? <Link href="/profile" /> : undefined}>
          <UserCircleIcon className="size-6" />
          {"Edit profile"}
        </DropdownMenuItem>

        <DropdownMenuItem disabled={!profile} render={profile ? <Link href="/settings" /> : undefined}>
          <GearIcon className="size-6" />
          {"Settings"}
        </DropdownMenuItem>

        <DropdownMenuSeparator />

        <DropdownMenuItem variant="destructive" disabled={!profile || loggingOut} aria-busy={loggingOut} closeOnClick={false} onClick={logout}>
          {loggingOut ? <Spinner aria-hidden="true" /> : <LogOutIcon />}
          Logout
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
