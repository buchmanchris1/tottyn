import {
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ScrollArea } from "@/components/ui/scroll-area";
import type { ReactNode } from "react";

interface FormDialogContentProps {
  title: string;
  children: ReactNode;
}

export default function FormDialogContent({
  title,
  children,
}: FormDialogContentProps) {
  return (
    <DialogContent className="max-h-[90dvh] w-full grid-cols-1 overflow-hidden p-0 sm:max-w-2xl">
      <ScrollArea scrollbars="vertical" className="max-h-[90dvh] min-w-0">
        <div className="p-6 sm:p-8">
          <DialogHeader className="pe-8">
            <DialogTitle className="text-xl sm:text-2xl">{title}</DialogTitle>
          </DialogHeader>
          {children}
        </div>
      </ScrollArea>
    </DialogContent>
  );
}
