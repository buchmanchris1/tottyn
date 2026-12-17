import FormDialogContent from "@/components/common/form-dialog-content";
import { Dialog } from "@/components/ui/dialog";
import type { MailProfileData } from "../data";
import MailPreview from "./mail-preview";

type Props = {
  data: MailProfileData;
  category: keyof MailProfileData;
  id: string;
  onClose: () => void;
};

export default function PreviewDialog({ data, category, id, onClose }: Props) {
  const row = data[category].find((entry) => entry.id === id);
  const profile =
    category === "profiles"
      ? data.profiles.find((entry) => entry.id === id)
      : undefined;
  const sender = data["sender-names"].find(
    (entry) =>
      entry.id === (category === "sender-names" ? id : profile?.senderName),
  );
  const subject = data.subjects.find(
    (entry) => entry.id === (category === "subjects" ? id : profile?.subject),
  );
  const template = data.templates.find(
    (entry) => entry.id === (category === "templates" ? id : profile?.template),
  );

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <FormDialogContent title={row?.name ?? "Message preview"}>
        <div className="mt-4 min-w-0 wrap-anywhere">
          {row ? (
            <MailPreview
              senderName={
                sender?.name ??
                (profile ? "No sender selected" : "Sample sender")
              }
              subject={
                subject?.subject ??
                (profile ? "No subject selected" : "Subject preview")
              }
              body={
                template?.body ?? (profile ? "No template selected" : undefined)
              }
              bodyHtml={template?.bodyHtml}
            />
          ) : (
            <p>This entry is no longer available.</p>
          )}
        </div>
      </FormDialogContent>
    </Dialog>
  );
}
