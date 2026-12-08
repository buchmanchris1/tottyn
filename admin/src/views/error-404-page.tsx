import Image from "next/image";
import Link from "next/link";

import { cn } from "@/utils";

import GridShape from "@/components/common/grid-shape";
import { Button } from "@/components/ui/button";

export interface Error404PageProps {
  title?: string;
  description?: string;
  homeLinkText?: string;
  homeHref?: string;
  className?: string;
}

export default function Error404Page({
  title,
  description,
  homeLinkText,
  homeHref = "/",
  className,
}: Error404PageProps) {
  return (
    <div
      className={cn(
        "relative z-1 flex min-h-screen flex-col items-center justify-center overflow-hidden p-6",
        className,
      )}
    >
      <GridShape />
      <div className="mx-auto w-full max-w-60.5 text-center sm:max-w-118">
        <h1 className="mb-8 text-2xl font-bold text-gray-800 xl:text-heading-one dark:text-white/90">
          {title ?? "ERROR"}
        </h1>

        <Image
          src="/images/404.svg"
          alt="404"
          className="h-auto w-full dark:hidden"
          width={472}
          height={158}
          loading="eager"
        />
        <Image
          src="/images/404-dark.svg"
          alt="404"
          className="hidden h-auto w-full dark:block"
          width={472}
          height={158}
          loading="eager"
        />

        <p className="mt-10 mb-6 text-base text-gray-700 sm:text-lg dark:text-gray-400">
          {description ?? "We can’t seem to find the page you are looking for!"}
        </p>

        <Button
          size="lg"
          variant="outline"
          className="h-12.5 bg-white"
          nativeButton={false}
          render={<Link href={homeHref} />}
        >
          {homeLinkText ?? "Back to Home Page"}
        </Button>
      </div>

      <p className="absolute inset-s-1/2 bottom-6 -translate-x-1/2 text-center text-sm text-gray-500 rtl:translate-x-1/2 dark:text-gray-400">
        &copy; {new Date().getFullYear()} - TOTTYN
      </p>
    </div>
  );
}
