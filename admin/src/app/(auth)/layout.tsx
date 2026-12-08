import Image from "next/image";

import { ThemeProvider } from "@/context/theme-context";

import GridShape from "@/components/common/grid-shape";
import ThemeToggler from "@/components/common/theme-toggler";

export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="relative z-1 bg-white dark:bg-gray-900">
      <ThemeProvider>
        <div className="flex min-h-dvh flex-col justify-center gap-8 p-6 lg:grid lg:grid-cols-2 lg:items-stretch lg:gap-0 lg:p-0">
          <div className="relative isolate flex items-center justify-center lg:col-start-2 lg:row-start-1 lg:bg-brand-950 lg:dark:bg-white/5">
            <div className="hidden lg:block">
              <GridShape />
            </div>

            <div className="flex max-w-xs flex-col items-center gap-4">
              <Image
                width={231}
                height={48}
                src="/favicons/logo.svg"
                alt="TOTTYN"
                className="h-auto w-57.75 lg:hidden dark:hidden"
              />
              <Image
                width={231}
                height={48}
                src="/favicons/auth-logo.svg"
                alt="TOTTYN"
                className="hidden h-auto w-57.75 lg:block dark:block"
              />
              <p className="text-center text-gray-500 lg:text-gray-400 dark:text-white/60">
                {
                  "The only trademark tool you need while running this camapaign."
                }
              </p>
            </div>
          </div>

          <div className="flex items-center lg:col-start-1 lg:row-start-1 lg:px-6 lg:py-10">
            {children}
          </div>

          <div className="fixed inset-e-6 bottom-6 z-50 hidden sm:block">
            <ThemeToggler />
          </div>
        </div>
      </ThemeProvider>
    </div>
  );
}
