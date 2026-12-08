"use client";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown";
import { IoEllipsisHorizontal as HorizontalDotsIcon } from "react-icons/io5";

export default function CardHeader() {
  return (
    <div className="flex justify-between">
      <div>
        <h3 className="text-lg font-semibold text-gray-800 dark:text-white/90">
          {"Monthly Target"}
        </h3>
      </div>

      <DropdownMenu>
        <DropdownMenuTrigger render={<Button variant="ghost" size="icon-xs" />}>
          <HorizontalDotsIcon />
        </DropdownMenuTrigger>{" "}
        <DropdownMenuContent align="end" className="w-40">
          <DropdownMenuItem>{"View More"}</DropdownMenuItem>
          <DropdownMenuItem variant="destructive">{"Delete"}</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
