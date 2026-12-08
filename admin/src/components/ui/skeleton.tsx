import { cn } from "@/utils";

function Skeleton({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="skeleton"
      aria-hidden="true"
      className={cn("rounded-md bg-gray-200 motion-safe:animate-pulse dark:bg-gray-800", className)}
      {...props}
    />
  );
}

export { Skeleton };
