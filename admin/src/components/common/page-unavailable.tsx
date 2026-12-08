import { Button } from "@/components/ui/button";

export default function PageUnavailable({ page, onRetry }: {
  page: string;
  onRetry: () => void;
}) {
  return (
    <section className="flex min-h-[calc(100svh-8rem)] flex-col items-center justify-center gap-4 px-4 text-center">
      <h1 role="status" className="text-lg font-semibold text-gray-800 dark:text-white/90">
        {page} is unavailable
      </h1>
      <Button variant="outline" onClick={onRetry}>Retry</Button>
    </section>
  );
}
