"use client";

import ComponentCard from "@/components/common/component-card";
import PageUnavailable from "@/components/common/page-unavailable";
import { subjectFields } from "@/components/includes/mail-profiles/management/modals/subject/schema";
import { useMailProfiles } from "@/components/includes/mail-profiles/use-mail-profiles";
import { Checkbox } from "@/components/ui/checkbox";
import { Button, TextButton } from "@/components/ui/button";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect, useMemo, useRef, useState } from "react";
import toast from "react-hot-toast";
import { shakeInvalidInputs } from "@/utils/shake-invalid-inputs";
import {
  MailboxError,
  mailboxRequest,
  type MailboxData,
} from "@/components/includes/developer/mail-infrastructure/data";
import { useForm, useWatch } from "react-hook-form";
import { useMailLead } from "./use-mail-lead";
import ComposeSelect from "./compose-select";
import { composeSettings, otherOption } from "./data";
import { composeSchema, type ComposeFormData } from "./schema";
import TemplateInput from "./template-input";
import { SendEmailSkeleton } from "../mailer-skeleton";

export default function SendEmailForm() {
  const { data, failed, refresh } = useMailProfiles();
  const [usePool, setUsePool] = useState(true);
  const { lead, failed: leadFailed, refreshLead } = useMailLead(usePool);
  const [pendingSend, setPendingSend] = useState(false);
  const [cooldownRemaining, setCooldownRemaining] = useState(0);
  const [cooldownLoaded, setCooldownLoaded] = useState(false);
  const cooldownWasActive = useRef(false);
  const {
    control,
    register,
    setError,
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
  const fields = useMemo(() => {
    const body =
      data?.templates.find(({ id }) => id === template)?.fields ?? [];
    const title = subjectFields(
      data?.subjects.find(({ id }) => id === subject),
    );
    return [
      ...body.map((field) => ({
        field,
        group: "fields" as const,
        source: template,
      })),
      ...title
        .filter(({ key }) => !body.some((field) => field.key === key))
        .map((field) => ({
          field,
          group: "subjectFields" as const,
          source: subject,
        })),
    ];
  }, [data, template, subject]);
  const cooldownActive = cooldownRemaining > 0;

  useEffect(() => {
    let active = true;
    void mailboxRequest<MailboxData>()
      .then(({ cooldownRemaining: remaining }) => {
        if (active) {
          const remainingSeconds = remaining ?? 0;
          cooldownWasActive.current = remainingSeconds > 0;
          setCooldownRemaining(remainingSeconds);
          setCooldownLoaded(true);
        }
      })
      .catch(() => {
        if (active) setCooldownLoaded(true);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (cooldownWasActive.current && cooldownRemaining === 0) {
      if (!usePool) setValue("recipient", "", { shouldDirty: true });
      cooldownWasActive.current = false;
    }
  }, [cooldownRemaining, setValue, usePool]);

  useEffect(() => {
    if (!cooldownActive) return;
    const timer = window.setInterval(() => {
      setCooldownRemaining((remaining) => Math.max(0, remaining - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldownActive]);

  useEffect(() => {
    if (!usePool || !lead || !data) return;
    setValue("recipient", lead.recipient);
    clearErrors("recipient");
    for (const { field, group } of fields) {
      if (Object.hasOwn(lead.fields, field.key)) {
        setValue(`${group}.${field.key}`, lead.fields[field.key]);
      }
    }
  }, [usePool, lead, data, fields, setValue, clearErrors]);

  function resetRecipient() {
    setValue("recipient", "");
    clearTemplateFields();
    clearSubjectFields();
    for (const { field, group } of fields) {
      setValue(`${group}.${field.key}`, "");
    }
    clearErrors("recipient");
    refreshLead();
  }

  function clearTemplateFields() {
    setValue("fields", {});
    clearErrors("fields");
  }

  function clearSubjectFields() {
    setValue("subjectFields", {});
    clearErrors("subjectFields");
  }

  function applyProfile(id: string) {
    const profile = data?.profiles.find((entry) => entry.id === id);
    if (template !== profile?.template) clearTemplateFields();
    if (subject !== profile?.subject) clearSubjectFields();
    for (const { name } of composeSettings) {
      setValue(name, profile?.[name] ?? "");
      clearErrors(name);
    }
    clearErrors(["customName", "customSubject"]);
  }

  async function sendEmail(values: ComposeFormData) {
    if (usePool && !lead) return;
    setPendingSend(true);
    try {
      const result = await mailboxRequest<{
        status: "sent";
        cooldownSeconds: number;
        poolChanged: boolean;
      }>("/send", "POST", {
        ...values,
        leadVersion: usePool ? lead?.version : undefined,
        subjectFields: { ...values.subjectFields, ...values.fields },
      });
      cooldownWasActive.current = result.cooldownSeconds > 0;
      setCooldownRemaining(result.cooldownSeconds);
      if (usePool) resetRecipient();
      window.dispatchEvent(
        new CustomEvent("tottyn:mail-sent", {
          detail: { cooldownSeconds: result.cooldownSeconds },
        }),
      );
      toast.success("Email sent successfully.");
      if (result.poolChanged)
        toast.error(
          "The pool changed during sending. Check the lead before sending again.",
        );
    } catch (error) {
      if (error instanceof MailboxError) {
        if (usePool && error.fields.includes("recipient")) resetRecipient();
        for (const key of [
          "recipient",
          "template",
          "senderName",
          "subject",
        ] as const) {
          if (error.fields.includes(key)) setError(key, { type: "server" });
        }
        requestAnimationFrame(() =>
          shakeInvalidInputs(
            document.querySelectorAll('#compose-email [aria-invalid="true"]'),
          ),
        );
      }
      toast.error(
        error instanceof Error ? error.message : "The email could not be sent.",
      );
    } finally {
      setPendingSend(false);
    }
  }

  if (failed) return <PageUnavailable page="Mail settings" onRetry={refresh} />;
  if (!data) return <SendEmailSkeleton />;

  return (
    <ComponentCard title="Send Email" variant="seamless">
      <form
        id="compose-email"
        className="space-y-6"
        noValidate
        onSubmit={(event) => {
          const form = event.currentTarget;
          void handleSubmit(sendEmail, () => {
            toast.error("Check the highlighted email fields.");
            requestAnimationFrame(() =>
              shakeInvalidInputs(
                form.querySelectorAll('[aria-invalid="true"]'),
              ),
            );
          })(event);
        }}
      >
        <fieldset
          disabled={!cooldownLoaded || pendingSend || cooldownRemaining > 0}
          className="min-w-0 space-y-6 disabled:opacity-70"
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
                <div
                  key={name}
                  className={
                    name === "subject"
                      ? "space-y-3 lg:col-span-3"
                      : "space-y-3 lg:col-span-2"
                  }
                >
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
            <Field
              className="lg:col-span-3"
              data-invalid={Boolean(errors.recipient)}
            >
              <FieldLabel htmlFor="compose-recipient">
                To <span className="text-red-500">*</span>
              </FieldLabel>
              <Input
                id="compose-recipient"
                type="email"
                readOnly={usePool}
                aria-busy={usePool && !leadFailed && lead === undefined}
                placeholder={
                  usePool && !lead
                    ? leadFailed
                      ? "Leads pool unavailable"
                      : lead === null
                        ? "No emails in the leads pool"
                        : "Loading lead…"
                    : undefined
                }
                {...register("recipient")}
                required
                aria-invalid={Boolean(errors.recipient)}
              />
              <FieldError errors={[errors.recipient]} />
              <div className="flex flex-wrap items-center gap-3">
                <FieldLabel
                  htmlFor="compose-pool"
                  className="cursor-pointer items-center"
                >
                  <Checkbox
                    id="compose-pool"
                    className="motion-safe:duration-200 motion-reduce:transition-none"
                    checked={usePool}
                    disabled={!cooldownLoaded || pendingSend || cooldownActive}
                    onCheckedChange={(checked) => {
                      setUsePool(checked);
                      resetRecipient();
                    }}
                  />
                  Leads pool data
                </FieldLabel>
                {usePool && (leadFailed || lead === null) && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={resetRecipient}
                  >
                    {leadFailed ? "Retry" : "Refresh"}
                  </Button>
                )}
              </div>
            </Field>
          </div>
          {fields.length > 0 && (
            <section className="space-y-4 border-t border-gray-200 pt-6 dark:border-gray-800">
              <h4 className="text-base font-semibold text-gray-800 dark:text-white/90">
                Template Fields
              </h4>
              <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                {fields.map(({ field, group, source }) => (
                  <TemplateInput
                    key={`${group}-${source}-${field.key}`}
                    group={group}
                    field={field}
                    register={register}
                    error={errors[group]?.[field.key]}
                  />
                ))}
              </div>
            </section>
          )}
        </fieldset>
        <div className="flex flex-wrap items-center justify-end gap-3">
          <TextButton
            type="submit"
            variant="black"
            size="lg"
            className="w-40"
            disabled={(usePool && !lead) || !cooldownLoaded || cooldownActive}
            pending={isSubmitting || pendingSend}
          >
            Send
          </TextButton>
        </div>
      </form>
    </ComponentCard>
  );
}
