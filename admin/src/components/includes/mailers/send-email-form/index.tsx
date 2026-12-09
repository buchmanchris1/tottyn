"use client";

import ComponentCard from "@/components/common/component-card";
import PageUnavailable from "@/components/common/page-unavailable";
import { subjectFields } from "@/components/includes/mail-profiles/management/modals/subject/schema";
import { useMailProfiles } from "@/components/includes/mail-profiles/use-mail-profiles";
import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { zodResolver } from "@hookform/resolvers/zod";
import { IoSend as SendIcon } from "react-icons/io5";
import { useState } from "react";
import Link from "next/link";
import toast from "react-hot-toast";
import { shakeInvalidInputs } from "@/utils/shake-invalid-inputs";
import { Spinner } from "@/components/ui/spinner";
import { mailboxRequest, type MailboxData } from "@/components/includes/developer/mail-infrastructure/data";
import { useForm, useWatch } from "react-hook-form";
import ComposeSelect from "./compose-select";
import {
  composeSettings,
  otherOption,
} from "./data";
import { composeSchema, type ComposeFormData } from "./schema";
import TemplateInput from "./template-input";
import { SendEmailSkeleton } from "../mailer-skeleton";

export default function SendEmailForm() {
  const { data, failed, refresh } = useMailProfiles();
  const [queued, setQueued] = useState(false);
  const {
    control,
    register,
    handleSubmit,
    setValue,
    clearErrors,
    formState: { errors, isSubmitting },
  } = useForm<ComposeFormData>({
    resolver: zodResolver(composeSchema(data?.templates, data?.subjects)),
    defaultValues: {
      profile: "",
      recipient: "",
      template: "",
      senderName: "",
      subject: "",
      customName: "",
      customSubject: "",
      fields: {},
      subjectFields: {},
    },
  });
  const [template, senderName, subject] = useWatch({
    control,
    name: ["template", "senderName", "subject"],
  });
  const fields = data?.templates.find(({ id }) => id === template)?.fields ?? [];

  function clearTemplateFields() {
    setValue("fields", {});
    clearErrors("fields");
  }

  const subjectInputs = subjectFields(data?.subjects.find(({ id }) => id === subject));

  function clearSubjectFields() {
    setValue("subjectFields", {});
    clearErrors("subjectFields");
  }

  function applyProfile(id: string) {
    const profile = data?.profiles.find((entry) => entry.id === id);
    clearTemplateFields();
    clearSubjectFields();
    for (const { name } of composeSettings) {
      setValue(name, profile?.[name] ?? "");
      clearErrors(name);
    }
    clearErrors(["customName", "customSubject"]);
    setQueued(false);
  }

  async function sendTest(values: ComposeFormData) {
    if (!data || data.templates.find(({ id }) => id === values.template)?.name !== "Test" ||
      data["sender-names"].find(({ id }) => id === values.senderName)?.name !== "Test" ||
      data.subjects.find(({ id }) => id === values.subject)?.name !== "Test") {
      toast.error("Select the Test profile to send an SMTP test.");
      return;
    }
    try {
      const { accounts } = await mailboxRequest<MailboxData>();
      const account = accounts.find(({ email }) => email.toLowerCase() === values.recipient.toLowerCase());
      if (!account) {
        toast.error("Enter the address of a configured SMTP mailbox.");
        return;
      }
      await mailboxRequest("/account/" + account.id + "/test", "POST");
      setQueued(true);
      toast.success("SMTP test queued.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not queue the SMTP test.");
    }
  }

  if (failed) return <PageUnavailable page="Mail settings" onRetry={refresh} />;
  if (!data) return <SendEmailSkeleton />;

  return (
    <ComponentCard title="Send Email" variant="seamless">
      <form
        className="space-y-6"
        noValidate
        onChange={() => setQueued(false)}
        onSubmit={(event) => {
          const form = event.currentTarget;
          void handleSubmit(sendTest, () => {
            requestAnimationFrame(() => shakeInvalidInputs(form.querySelectorAll('[aria-invalid="true"]')));
          })(event);
        }}
      >
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-6">
          <ComposeSelect
            control={control}
            className="lg:col-span-2"
            name="profile"
            label="Profile"
            options={data.profiles}
            optional
            onChange={applyProfile}
          />
          {composeSettings.map((setting) => {
            const { name, label, tab } = setting;
            const custom = "custom" in setting ? setting.custom : undefined;
            const showCustom =
              (name === "senderName" && senderName === otherOption) ||
              (name === "subject" && subject === otherOption);
            const options = data[tab];
            return (
              <div key={name} className={name === "subject" ? "space-y-3 lg:col-span-3" : "space-y-3 lg:col-span-2"}>
                <ComposeSelect
                  control={control}
                  name={name}
                  label={label}
                  options={
                    custom
                      ? [...options, { id: otherOption, name: "Other" }]
                      : options
                  }
                  onChange={() => {
                    setQueued(false);
                    if (name === "template") clearTemplateFields();
                    if (name === "subject") clearSubjectFields();
                  }}
                />
                {name === "subject" && subjectInputs.map((field) => (
                  <TemplateInput key={subject + field.key} group="subjectFields" field={field}
                    register={register} error={errors.subjectFields?.[field.key]} />
                ))}
                {custom && showCustom && (
                  <Field data-invalid={Boolean(errors[custom])}>
                    <FieldLabel htmlFor={custom}>
                      Custom {label} <span className="text-red-500">*</span>
                    </FieldLabel>
                    <Input
                      id={custom}
                      {...register(custom)}
                      required
                      aria-invalid={Boolean(errors[custom])}
                    />
                    <FieldError errors={[errors[custom]]} />
                  </Field>
                )}
              </div>
            );
          })}
          <Field className="lg:col-span-3" data-invalid={Boolean(errors.recipient)}>
            <FieldLabel htmlFor="compose-recipient">
              To <span className="text-red-500">*</span>
            </FieldLabel>
            <Input
              id="compose-recipient"
              type="email"
              {...register("recipient")}
              required
              aria-invalid={Boolean(errors.recipient)}
            />
            <FieldError errors={[errors.recipient]} />
          </Field>
        </div>
        {fields.length > 0 && (
          <section className="space-y-4 border-t border-gray-200 pt-6 dark:border-gray-800">
            <h4 className="text-base font-semibold text-gray-800 dark:text-white/90">
              Template Fields
            </h4>
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {fields.map((field) => (
                <TemplateInput
                  key={`${template}-${field.key}`}
                  field={field}
                  register={register}
                  error={errors.fields?.[field.key]}
                />
              ))}
            </div>
          </section>
        )}
        <div className="flex flex-wrap items-center justify-end gap-3">
          {queued && (
            <p
              role="status"
              className="text-sm text-gray-500 dark:text-gray-400"
            >
              Check the test status in <Link href="/developer/mail-infrastructure" className="text-brand-600 underline dark:text-brand-400">Mail Infrastructure</Link>.
            </p>
          )}
          <Button type="submit" variant="outline" size="lg" className="w-40" disabled={isSubmitting || queued} aria-busy={isSubmitting} aria-label="Send Email">
            {isSubmitting ? <Spinner /> : <><SendIcon aria-hidden />Send Email</>}
          </Button>
        </div>
      </form>
    </ComponentCard>
  );
}
