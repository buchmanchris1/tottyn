import AdminToaster from "@/components/common/admin-toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { ThemeProvider } from "@/context/theme-context";
import { cn } from "@/utils";
import { DirectionProvider } from "@base-ui/react/direction-provider";
import "flatpickr/dist/flatpickr.css";
import { Outfit } from "next/font/google";
import "simplebar-react/dist/simplebar.min.css";
import "swiper/css/bundle";
import "./globals.css";

const outfit = Outfit({
  subsets: ["latin"],
});

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" dir="ltr">
      <body
        className={cn("relative isolate dark:bg-gray-900", outfit.className)}
      >
        <ThemeProvider>
          <DirectionProvider direction="ltr">
            <TooltipProvider>{children}</TooltipProvider>
            <AdminToaster />
          </DirectionProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
