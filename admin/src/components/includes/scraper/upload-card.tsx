import ComponentCard from "@/components/common/component-card";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import {
  IoCheckmarkCircle as CheckCircleIcon,
  IoDocumentText as FileIcon,
  IoTrash as TrashBinIcon,
  IoCloudUpload as UploadIcon,
} from "react-icons/io5";
import { cn } from "@/utils";
import { useDropzone } from "react-dropzone";

interface UploadCardProps {
  fileName?: string;
  running: boolean;
  uploading: boolean;
  removing: boolean;
  status: string;
  onFile: (file: File) => void;
  onRemove: () => void;
}

export default function UploadCard({
  fileName,
  running,
  uploading,
  removing,
  status,
  onFile,
  onRemove,
}: UploadCardProps) {
  const { getRootProps, getInputProps, isDragActive, open } = useDropzone({
    multiple: false,
    noClick: true,
    noKeyboard: true,
    disabled: running || uploading,
    onDrop: ([accepted], rejected) => {
      const file = accepted ?? rejected[0]?.file;
      if (file) onFile(file);
    },
  });

  return (
    <ComponentCard title="Upload Files" variant="seamless">
      <div className="space-y-4">
        <div
          {...getRootProps({
            className: cn(
              "flex min-h-44 flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-gray-300 bg-gray-50 p-5 text-center text-gray-800 transition-colors dark:border-gray-700 dark:bg-gray-900 dark:text-white/90",
              isDragActive &&
                "border-brand-500 bg-brand-50 dark:border-brand-400 dark:bg-brand-950",
            ),
          })}
        >
          <input {...getInputProps()} />
          <span className="flex size-11 items-center justify-center rounded-xl bg-brand-50 text-brand-600 dark:bg-brand-500/15 dark:text-brand-300">
            <UploadIcon size={18} className="size-5" />
          </span>
          <span className="text-sm font-medium">
            {isDragActive
              ? "Drop your file here"
              : "Drag and drop your file here"}
          </span>
          <Button
            type="button"
            variant="outline"
            onClick={open}
            disabled={running || uploading}
            aria-busy={uploading}
            className="relative"
          >
            <span className={uploading ? "invisible" : undefined}>Browse Files</span>
            {uploading && <Spinner className="absolute" aria-label="Reading workbook" />}
          </Button>
        </div>
        {fileName && (
          <div className="flex items-center gap-3 rounded-xl border border-gray-200 bg-gray-50 p-3 dark:border-gray-800 dark:bg-gray-900">
            <FileIcon
              width={25}
              height={24}
              className="size-5 shrink-0 text-brand-600 dark:text-brand-300"
            />
            <div className="min-w-0 flex-1" role="status">
              <p className="text-sm font-medium wrap-anywhere text-gray-800 dark:text-white/90">
                {fileName}
              </p>
              <p className="text-xs capitalize text-gray-500 dark:text-gray-400">{status}</p>
            </div>
            <div className="flex shrink-0 items-center gap-1">
              <CheckCircleIcon className="size-5 shrink-0 text-green-600 dark:text-green-400" />
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                className="text-red-600 hover:text-red-700 dark:text-red-400 dark:hover:text-red-300"
                onClick={onRemove}
                disabled={running || uploading || (status !== "ready" && status !== "complete")}
                aria-label="Remove file"
                aria-busy={removing}
              >
                {removing ? <Spinner aria-hidden="true" /> : <TrashBinIcon className="size-5" />}
              </Button>
            </div>
          </div>
        )}
      </div>
    </ComponentCard>
  );
}
