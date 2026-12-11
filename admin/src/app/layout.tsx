import AdminToaster from "@/components/common/admin-toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { ThemeProvider } from "@/context/theme-context";
import { DirectionProvider } from "@base-ui/react/direction-provider";
import "flatpickr/dist/flatpickr.css";
import "simplebar-react/dist/simplebar.min.css";
import "swiper/css/bundle";
import "./globals.css";

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" dir="ltr">
      <body
        className="relative isolate dark:bg-gray-900"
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
