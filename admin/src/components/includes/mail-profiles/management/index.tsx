"use client";

import ComponentCard from "@/components/common/component-card";
import ConfirmationDialog from "@/components/common/confirmation-dialog";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { IoAdd as PlusIcon, IoAlbums, IoArrowUndo, IoAt, IoDocumentText, IoPerson, IoText, IoTrash as TrashBinIcon } from "react-icons/io5";
import { useState } from "react";
import { managementTabs } from "./data";
import ManagementTable from "./management-table";
import MailProfileDialog from "./modals/mail-profile";
import ReplyToDialog from "./modals/reply-to";
import SenderNameDialog from "./modals/sender-name";
import SubjectDialog from "./modals/subject";
import type { SubjectFormData } from "./modals/subject/schema";
import TemplateDialog from "./modals/template";
import { templates } from "./modals/template/data";
import type { TemplateFormData } from "./modals/template/schema";
import type { ManagementRow } from "./types";

type Editor =
  | { type: "profile"; profile?: ManagementRow }
  | { type: "subject"; initialValues?: SubjectFormData }
  | { type: "sender-name"; initialName?: string }
  | { type: "reply-to"; initialAddress?: string }
  | { type: "template"; initialValues?: TemplateFormData };

const categoryIcons = {
  profiles: IoAlbums,
  templates: IoDocumentText,
  "sender-names": IoPerson,
  "sender-emails": IoAt,
  subjects: IoText,
  "reply-to": IoArrowUndo,
};

function CategoryLabel({ id, label }: { id: string; label: string }) {
  const Icon = categoryIcons[id as keyof typeof categoryIcons];
  return (
    <span className="inline-flex items-center gap-2">
      <Icon aria-hidden="true" className="size-4 shrink-0 text-gray-600 dark:text-gray-300" />
      {label}
    </span>
  );
}

export default function MailProfileManagement() {
  const [category, setCategory] = useState(managementTabs[0]);
  const activeTab = category.id;
  const [selected, setSelected] = useState<Set<string>>(() => new Set());
  const [confirmation, setConfirmation] = useState<string | null>(null);
  const [editor, setEditor] = useState<Editor | null>(null);
  const { addLabel } = category;
  const canEdit = [
    "profiles",
    "subjects",
    "sender-names",
    "reply-to",
    "templates",
  ].includes(activeTab);

  const openEditor = (row?: ManagementRow) => {
    if (activeTab === "profiles") {
      setEditor({ type: "profile", profile: row });
    }
    if (activeTab === "subjects") {
      setEditor({
        type: "subject",
        initialValues: row
          ? {
              name: row.name,
              subject: typeof row.detail === "string" ? row.detail : "",
            }
          : undefined,
      });
    }
    if (activeTab === "sender-names") {
      setEditor({ type: "sender-name", initialName: row?.name });
    }
    if (activeTab === "reply-to") {
      setEditor({ type: "reply-to", initialAddress: row?.name });
    }
    if (activeTab === "templates") {
      setEditor({
        type: "template",
        initialValues: row
          ? (templates[row.id] ?? { name: row.name, fields: [], body: "" })
          : undefined,
      });
    }
  };

  return (
    <ComponentCard title="Mail Profiles Management" variant="seamless">
      <div className="min-w-0 space-y-2">
        <div className="flex min-w-0 flex-wrap items-center justify-between gap-3">
          <Select value={activeTab} onValueChange={(value) => {
            const next = managementTabs.find((tab) => tab.id === value);
            if (next && next.id !== activeTab) {
              setCategory(next);
              setSelected(new Set());
            }
          }}>
            <SelectTrigger aria-label="Mail profile category" className="w-56 max-w-full data-[size=default]:h-10">
              <SelectValue><CategoryLabel {...category} /></SelectValue>
            </SelectTrigger>
            <SelectContent className="min-w-56">
              {managementTabs.map(({ id, label }) => (
                <SelectItem key={id} value={id} aria-label={label}
                  className="[&_[data-slot=select-item-indicator]_path]:[stroke-width:42]">
                  <CategoryLabel id={id} label={label} />
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <div className="ms-auto flex min-h-10 max-w-full shrink-0 gap-2 overflow-x-auto">
            {addLabel && (
              <>
                <Button
                  type="button"
                  variant="outline"
                  className="gap-2"
                  disabled={!selected.size}
                  onClick={() =>
                    setConfirmation(
                      `Delete ${selected.size} selected ${selected.size === 1 ? "entry" : "entries"}?`,
                    )
                  }
                >
                  <TrashBinIcon size={20} className="size-5" />
                  Delete Selected ({selected.size})
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  className="gap-2"
                  disabled={!canEdit}
                  onClick={() => openEditor()}
                >
                  <PlusIcon className="size-5" />
                  {addLabel}
                </Button>
              </>
            )}
          </div>
        </div>
        <ManagementTable
          key={activeTab}
          tab={category}
          selected={selected}
          onSelectionChange={setSelected}
          onDelete={(row) => setConfirmation(`Delete "${row.name}"?`)}
          onEdit={canEdit ? openEditor : undefined}
        />
      </div>
      {editor?.type === "profile" && (
        <MailProfileDialog
          profile={editor.profile}
          onClose={() => setEditor(null)}
        />
      )}
      {editor?.type === "subject" && (
        <SubjectDialog
          initialValues={editor.initialValues}
          onClose={() => setEditor(null)}
        />
      )}
      {editor?.type === "sender-name" && (
        <SenderNameDialog
          initialName={editor.initialName}
          onClose={() => setEditor(null)}
        />
      )}
      {editor?.type === "reply-to" && (
        <ReplyToDialog
          initialAddress={editor.initialAddress}
          onClose={() => setEditor(null)}
        />
      )}
      {editor?.type === "template" && (
        <TemplateDialog
          initialValues={editor.initialValues}
          onClose={() => setEditor(null)}
        />
      )}
      <ConfirmationDialog
        open={confirmation !== null}
        onOpenChange={(open) => {
          if (!open) setConfirmation(null);
        }}
        title={confirmation ?? ""}
        description="This is a preview of the delete confirmation. Your sample entries will stay in the table."
        confirmLabel="Confirm Delete"
        onConfirm={() => setConfirmation(null)}
      />
    </ComponentCard>
  );
}
