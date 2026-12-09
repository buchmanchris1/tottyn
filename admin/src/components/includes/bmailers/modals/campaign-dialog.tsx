import { useMailProfiles } from "@/components/includes/mail-profiles/use-mail-profiles";
import FormDialogContent from "@/components/common/form-dialog-content";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogFooter } from "@/components/ui/dialog";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { zodResolver } from "@hookform/resolvers/zod";
import { IoAdd as PlusIcon } from "react-icons/io5";
import { Controller, useFieldArray, useForm, useWatch } from "react-hook-form";
import {
  availableLeads,
  campaignSchema,
  categories,
  getFixedCount,
  type Campaign,
} from "../data";
import AllocationRow from "./allocation-row";

const modes = [
  { value: "live", label: "Single Bulking" },
  { value: "existing", label: "Multiple Bulking" },
] satisfies { value: Campaign["mode"]; label: string }[];

interface CampaignDialogProps {
  draft?: Campaign;
  onClose: () => void;
  onReview: (campaign: Campaign) => void;
}

export default function CampaignDialog({
  draft,
  onClose,
  onReview,
}: CampaignDialogProps) {
  const { data, failed, refresh } = useMailProfiles();
  const form = useForm<Campaign>({
    defaultValues: draft ?? {
      mode: "live",
      scope: "pool",
      emailCount: "",
      allocations: categories.map(({ id }) => ({
        category: id,
        option: "",
        custom: "",
        count: availableLeads || 1,
        remaining: false,
      })),
    },
    resolver: zodResolver(campaignSchema),
  });
  const {
    control,
    handleSubmit,
    register,
    getValues,
    clearErrors,
    formState: { errors },
  } = form;
  const { fields, append, remove, replace } = useFieldArray({
    control,
    name: "allocations",
  });

  const [mode, scope, emailCount] = useWatch({
    control,
    name: ["mode", "scope", "emailCount"],
  });
  const allocations = useWatch({ control, name: "allocations" });
  const multiple = mode === "existing";
  const total = scope === "custom" ? Number(emailCount) : availableLeads;

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <FormDialogContent title="Send Bulk Email">
        {!data && <div role="status" className="py-6">
          {failed ? <Button variant="outline" onClick={refresh}>Retry loading mail settings</Button> : "Loading mail settings?"}
        </div>}
        {data && (
        <form
          className="mt-4 space-y-6"
          noValidate
          onSubmit={handleSubmit(onReview)}
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <Field>
              <FieldLabel htmlFor="bulk-mode">Automation Type</FieldLabel>
              <Controller
                control={control}
                name="mode"
                render={({ field }) => (
                  <Select
                    items={modes}
                    value={field.value}
                    onValueChange={(value) => {
                      if (!value) return;
                      field.onChange(value);
                      if (value === "live") {
                        const allocations = getValues("allocations");
                        replace(
                          categories.map(({ id }) => {
                            const row = allocations.find(
                              (entry) => entry.category === id,
                            );
                            return {
                              ...row,
                              category: id,
                              option: row?.option ?? "",
                              custom: row?.custom ?? "",
                              count: availableLeads || 1,
                              remaining: false,
                            };
                          }),
                        );
                      }
                      clearErrors();
                    }}
                  >
                    <SelectTrigger id="bulk-mode" ref={field.ref}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {modes.map(({ value, label }) => (
                        <SelectItem key={value} value={value}>
                          {label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="bulk-available">Leads in Pool</FieldLabel>
              <Input id="bulk-available" value={availableLeads} disabled />
            </Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field>
              <FieldLabel htmlFor="bulk-scope">Sending Scope</FieldLabel>
              <Controller
                control={control}
                name="scope"
                render={({ field }) => (
                  <Select
                    items={[
                      { value: "pool", label: "Entire Lead Pool" },
                      { value: "custom", label: "Custom Email Count" },
                    ]}
                    value={field.value}
                    onValueChange={(value) => {
                      if (!value) return;
                      field.onChange(value);
                      clearErrors();
                    }}
                  >
                    <SelectTrigger id="bulk-scope" ref={field.ref}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="pool">Entire Lead Pool</SelectItem>
                      <SelectItem value="custom">Custom Email Count</SelectItem>
                    </SelectContent>
                  </Select>
                )}
              />
            </Field>
            {scope === "custom" && (
              <Field data-invalid={Boolean(errors.emailCount)}>
                <FieldLabel htmlFor="bulk-email-count">
                  Email Count <span className="text-red-500">*</span>
                </FieldLabel>
                <Input
                  id="bulk-email-count"
                  type="number"
                  min={1}
                  max={availableLeads}
                  step={1}
                  required
                  {...register("emailCount")}
                  aria-invalid={Boolean(errors.emailCount)}
                />
                <FieldError errors={[errors.emailCount]} />
              </Field>
            )}
          </div>
          <section className="space-y-4" aria-labelledby="bulk-allocations">
            <h4
              id="bulk-allocations"
              className="text-base font-semibold text-gray-800 dark:text-white/90"
            >
              {multiple ? "Email Allocations" : "Email Settings"}
            </h4>
            <div
              className={multiple ? "space-y-5" : "grid gap-4 sm:grid-cols-2"}
            >
              {categories.map(({ id, label }) => {
                const rows = fields
                  .map((row, index) => ({ row, index }))
                  .filter(({ row }) => row.category === id);
                const group = allocations.filter((row) => row.category === id);
                const fixed = getFixedCount(group);
                const remainingCount = Math.max(0, total - fixed);
                const hasRemainder = group.some((row) => row.remaining);
                return (
                  <div key={id} className="space-y-2">
                    {multiple && (
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-sm text-gray-500 tabular-nums dark:text-gray-400">
                          {label} ·{" "}
                          {fixed > total
                            ? `${fixed - total} over limit`
                            : `${hasRemainder ? 0 : remainingCount} unassigned`}
                        </p>
                        <Button
                          variant="outline"
                          size="sm"
                          type="button"
                          onClick={() =>
                            append(
                              {
                                category: id,
                                option: "",
                                custom: "",
                                count: 1,
                                remaining: false,
                              },
                              { shouldFocus: false },
                            )
                          }
                        >
                          <PlusIcon aria-hidden /> Add {label}
                        </Button>
                      </div>
                    )}
                    <FieldError errors={[errors.root?.[id]]} />
                    {rows.map(({ row, index }) => (
                      <AllocationRow
                        options={data[id]}
                        key={row.id}
                        category={id}
                        label={label}
                        index={index}
                        form={form}
                        multiple={multiple}
                        remainingCount={remainingCount}
                        remainderTaken={
                          hasRemainder && !allocations[index]?.remaining
                        }
                        onRemove={
                          rows.length > 1 ? () => remove(index) : undefined
                        }
                      />
                    ))}
                  </div>
                );
              })}
            </div>{" "}
          </section>
          <DialogFooter variant="form">
            <DialogClose render={<Button variant="outline">Cancel</Button>} />
            <Button type="submit">Start Bulking</Button>
          </DialogFooter>
        </form>
        )}
      </FormDialogContent>
    </Dialog>
  );
}
