"use client";

import { Button } from "@/components/ui/button";
import { useTheme } from "@/context/theme-context";
import { IoMoon as MoonIcon, IoSunny as SunIcon } from "react-icons/io5";

export default function ThemeToggleButton() {
  const { toggleTheme, theme } = useTheme();

  return (
    <Button
      variant="outline"
      size="icon-lg"
      className="relative"
      aria-label="Toggle notifications"
      onClick={toggleTheme}
    >
      {theme === "dark" ? <SunIcon size={16} /> : <MoonIcon size={20} />}
    </Button>
  );
}
