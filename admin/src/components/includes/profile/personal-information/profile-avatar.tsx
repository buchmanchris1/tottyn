"use client";

import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { cn, getInitials } from "@/utils";

interface ProfileAvatarProps {
  firstName: string;
  lastName: string;
  variant: "header" | "profile";
}

export default function ProfileAvatar({
  firstName,
  lastName,
  variant,
}: ProfileAvatarProps) {
  return (
    <Avatar
      aria-hidden="true"
      className={
        variant === "header"
          ? "me-3 size-11 overflow-hidden rounded-lg"
          : "size-16 shrink-0 sm:size-20"
      }
    >
      <AvatarFallback
        className={cn(
          "bg-brand-50 font-medium text-brand-700 dark:bg-brand-500/15 dark:text-brand-300",
          variant === "header" ? "rounded-lg" : "text-xl sm:text-2xl",
        )}
      >
        {getInitials(firstName.trim())[0]}
        {getInitials(lastName.trim())[0]}
      </AvatarFallback>
    </Avatar>
  );
}
