"use client";

import ComponentCard from "@/components/common/component-card";
import ConfirmationDialog from "@/components/common/confirmation-dialog";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { IoAlbums, IoDocumentText, IoPerson, IoText, IoTrash as TrashBinIcon } from "react-icons/io5";
import { useState } from "react";
import { managementTableData, managementTabs, type MailProfileData } from "./data";
import { profileRequest } from "../use-mail-profiles";
import toast from "react-hot-toast";
import PreviewDialog from "./modals/preview-dialog";
import ManagementTable from "./management-table";
import MailProfileDialog from "./modals/mail-profile";
import SenderNameDialog from "./modals/sender-name";
import SubjectDialog from "./modals/subject";
import type { SubjectFormData } from "./modals/subject/schema";
import TemplateDialog from "./modals/template";
import type { TemplateFormData } from "./modals/template/schema";
import type { ManagementRow } from "./types";

type Editor =
  | { type: "profile"; profile?: ManagementRow }
  | { type: "subject"; initialValues?: SubjectFormData }
  | { type: "sender-name"; initialName?: string }
  | { type: "template"; initialValues?: TemplateFormData };

const categoryIcons = {
  profiles: IoAlbums,
  templates: IoDocumentText,
  "sender-names": IoPerson,
  subjects: IoText,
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

export default function MailProfileManagement({ data, onUpdate }: { data: MailProfileData; onUpdate: () => void }) {
  const [category, setCategory] = useState<(typeof managementTabs)[number]>(managementTabs[0]);
  const activeTab = category.id;
  const [selected, setSelected] = useState<Set<string>>(() => new Set());
  const [confirmation, setConfirmation] = useState<{ title: string; description: string; ids: string[] } | null>(null);
  const [editor, setEditor] = useState<Editor | null>(null);
  const [previewId, setPreviewId] = useState<string>();
  const [editingId, setEditingId] = useState<string>();
  const [deleting, setDeleting] = useState(false);
  const addLabel = "addLabel" in category ? category.addLabel : undefined;
  const tab = managementTableData(data, activeTab);

  async function save(values: object) {
    try {
      await profileRequest(activeTab, "PUT", { ...values, id: editingId });
      setEditor(null);
      onUpdate();
      toast.success("Settings saved.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not save settings.");
    }
  }

  async function remove() {
    if (!confirmation) return;
    setDeleting(true);
    try {
      await profileRequest(activeTab, "DELETE", { ids: confirmation.ids });
      setSelected(new Set());
      setConfirmation(null);
      onUpdate();
      toast.success("Settings deleted.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not delete settings.");
    } finally { setDeleting(false); }
  }
  const canEdit = [
    "profiles",
    "subjects",
    "sender-names",
    "templates",
  ].includes(activeTab);

  const openEditor = (row?: ManagementRow) => {
    setEditingId(row?.id);
    if (activeTab === "profiles") {
      setEditor({ type: "profile", profile: row });
    }
    if (activeTab === "subjects") {
      setEditor({
        type: "subject",
        initialValues: data.subjects.find(({ id }) => id === row?.id),
      });
    }
    if (activeTab === "sender-names") {
      setEditor({ type: "sender-name", initialName: row?.name });
    }
    if (activeTab === "templates") {
      setEditor({
        type: "template",
        initialValues: data.templates.find(({ id }) => id === row?.id),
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
                      {
                        title: `Delete ${selected.size} ${selected.size === 1 ? "entry" : "entries"}?`,
                        description: "Permanently remove the selected entries from shared mail settings.",
                        ids: [...selected],
                      },
                    )
                  }
                >
                  <TrashBinIcon size={20} className="size-5" />
                  Delete Selected ({selected.size})
                </Button>
                <Button
                  type="button"
                  variant="black"
                  className="gap-2"
                  disabled={!canEdit}
                  onClick={() => openEditor()}
                >
                  {addLabel}
                </Button>
              </>
            )}
          </div>
        </div>
        <ManagementTable
          key={activeTab}
          tab={tab}
          selected={selected}
          onSelectionChange={setSelected}
          onDelete={(row) => setConfirmation({
            title: `Delete "${row.name}"?`,
            description: "Permanently remove this entry from shared mail settings.",
            ids: [row.id],
          })}
          onPreview={(row) => setPreviewId(row.id)}
          onEdit={canEdit ? openEditor : undefined}
        />
      </div>
      {previewId && (
        <PreviewDialog data={data} category={activeTab} id={previewId} onClose={() => setPreviewId(undefined)} />
      )}
      {editor?.type === "profile" && (
        <MailProfileDialog
          profile={data.profiles.find(({ id }) => id === editor.profile?.id)}
          data={data}
          onClose={() => setEditor(null)}
          onSave={save}
        />
      )}
      {editor?.type === "subject" && (
        <SubjectDialog
          initialValues={editor.initialValues}
          onClose={() => setEditor(null)}
          onSave={save}
        />
      )}
      {editor?.type === "sender-name" && (
        <SenderNameDialog
          initialName={editor.initialName}
          onClose={() => setEditor(null)}
          onSave={save}
        />
      )}
      {editor?.type === "template" && (
        <TemplateDialog
          initialValues={editor.initialValues}
          onClose={() => setEditor(null)}
          onSave={save}
        />
      )}
      <ConfirmationDialog
        open={confirmation !== null}
        onOpenChange={(open) => {
          if (!open && !deleting) setConfirmation(null);
        }}
        title={confirmation?.title ?? ""}
        description={confirmation?.description ?? ""}
        pending={deleting}
        confirmLabel="Delete"
        onConfirm={() => void remove()}
      />
    </ComponentCard>
  );
}
