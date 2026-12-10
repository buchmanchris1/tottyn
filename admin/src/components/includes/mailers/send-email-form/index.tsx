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
import { useEffect, useRef, useState } from "react";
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
  const [pendingSend, setPendingSend] = useState(false);
  const [cooldownRemaining, setCooldownRemaining] = useState(0);
  const [cooldownLoaded, setCooldownLoaded] = useState(false);
  const cooldownWasActive = useRef(false);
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
  const cooldownActive = cooldownRemaining > 0;

  useEffect(() => {
    let active = true;
    void mailboxRequest<MailboxData>().then(({ cooldownRemaining: remaining }) => {
      if (active) {
        const remainingSeconds = remaining ?? 0;
        cooldownWasActive.current = remainingSeconds > 0;
        setCooldownRemaining(remainingSeconds);
        setCooldownLoaded(true);
      }
    }).catch(() => {
      if (active) setCooldownLoaded(true);
    });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (cooldownWasActive.current && cooldownRemaining === 0) {
      setValue("recipient", "", { shouldDirty: true });
      cooldownWasActive.current = false;
    }
  }, [cooldownRemaining, setValue]);

  useEffect(() => {
    if (!cooldownActive) return;
    const timer = window.setInterval(() => {
      setCooldownRemaining((remaining) => Math.max(0, remaining - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldownActive]);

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
  }

  async function sendEmail(values: ComposeFormData) {
    setPendingSend(true);
    try {
    const result = await mailboxRequest<{
        status: "sent"; cooldownSeconds: number;
    }>("/send", "POST", {
      ...values,
      subjectFields: { ...values.fields, ...values.subjectFields },
    });
      cooldownWasActive.current = result.cooldownSeconds > 0;
      setCooldownRemaining(result.cooldownSeconds);
      setPendingSend(false);
      window.dispatchEvent(new CustomEvent("tottyn:mail-sent", { detail: { cooldownSeconds: result.cooldownSeconds } }));
      toast.success("Email sent successfully.");
    } catch (error) {
      setPendingSend(false);
      toast.error(error instanceof Error ? error.message : "The email could not be sent.");
    }
  }

  if (failed) return <PageUnavailable page="Mail settings" onRetry={refresh} />;
  if (!data) return <SendEmailSkeleton />;

  return (
    <ComponentCard title="Send Email" variant="seamless">
      <form
        className="space-y-6"
        noValidate
        onSubmit={(event) => {
          const form = event.currentTarget;
          void handleSubmit(sendEmail, () => {
            requestAnimationFrame(() => shakeInvalidInputs(form.querySelectorAll('[aria-invalid="true"]')));
          })(event);
        }}
      >
        <fieldset disabled={!cooldownLoaded || pendingSend || cooldownRemaining > 0} className="min-w-0 space-y-6 disabled:opacity-70">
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
                    if (name === "template") clearTemplateFields();
                    if (name === "subject") clearSubjectFields();
                  }}
                />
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
        {(fields.length > 0 || subjectInputs.length > 0) && (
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
              {subjectInputs.filter((field) => !fields.some((templateField) => templateField.key === field.key)).map((field) => (
                <TemplateInput
                  key={`subject-${subject}-${field.key}`}
                  group="subjectFields"
                  field={field}
                  register={register}
                  error={errors.subjectFields?.[field.key]}
                />
              ))}
            </div>
          </section>
        )}
        </fieldset>
        <div className="flex flex-wrap items-center justify-end gap-3">
          <Button type="submit" variant="outline" size="lg" className="w-40" disabled={!cooldownLoaded || isSubmitting || pendingSend || cooldownRemaining > 0} aria-busy={isSubmitting || pendingSend} aria-label="Send Email">
            {isSubmitting ? <Spinner /> : <><SendIcon aria-hidden />Send Email</>}
          </Button>
        </div>
      </form>
    </ComponentCard>
  );
}
