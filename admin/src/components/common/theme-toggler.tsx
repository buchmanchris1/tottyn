"use client";

import { Button } from "@/components/ui/button";
import { useTheme } from "@/context/theme-context";
import { IoMoon as MoonIcon, IoSunny as SunIcon } from "react-icons/io5";

export default function ThemeToggler() {
  const { toggleTheme } = useTheme();

  return (
    <Button onClick={toggleTheme} className="size-14 rounded-full">
      <MoonIcon size={20} className="block dark:hidden" />
      <SunIcon size={16} className="hidden dark:block" />
    </Button>
  );
}
