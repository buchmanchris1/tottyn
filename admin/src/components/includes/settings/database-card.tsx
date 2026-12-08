import ComponentCard from "@/components/common/component-card";
import { Button } from "@/components/ui/button";
import { IoTrash as TrashBinIcon } from "react-icons/io5";

interface DatabaseCardProps {
  onFlush: () => void;
  status: string;
}

export default function DatabaseCard({ onFlush, status }: DatabaseCardProps) {
  return (
    <ComponentCard title="Database" variant="seamless">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h4 className="font-medium text-gray-800 dark:text-white/90">
            Flush Database
          </h4>
          <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
            Preview the confirmation for clearing application data.
          </p>
        </div>
        <Button variant="destructive" onClick={onFlush}>
          <TrashBinIcon size={20} className="size-5" />
          <span>Flush Database</span>
        </Button>
      </div>
      <p
        role="status"
        className="text-sm text-gray-500 empty:hidden dark:text-gray-400"
      >
        {status}
      </p>
    </ComponentCard>
  );
}
