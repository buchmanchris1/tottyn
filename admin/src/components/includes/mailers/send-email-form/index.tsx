"use client";

import ComponentCard from "@/components/common/component-card";
import { templates } from "@/components/includes/mail-profiles/management/modals/template/data";
import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { zodResolver } from "@hookform/resolvers/zod";
import { IoSend as SendIcon } from "react-icons/io5";
import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import ComposeSelect from "./compose-select";
import {
  composeSettings,
  getOptions,
  getProfileValue,
  otherOption,
} from "./data";
import { composeSchema, type ComposeFormData } from "./schema";
import TemplateInput from "./template-input";

export default function SendEmailForm() {
  const [previewSubmitted, setPreviewSubmitted] = useState(false);
  const {
    control,
    register,
    handleSubmit,
    setValue,
    clearErrors,
    formState: { errors },
  } = useForm<ComposeFormData>({
    resolver: zodResolver(composeSchema),
    defaultValues: {
      profile: "",
      recipient: "",
      template: "",
      senderName: "",
      senderEmail: "",
      subject: "",
      replyTo: "",
      customName: "",
      customSubject: "",
      fields: {},
    },
  });
  const [template, senderName, subject] = useWatch({
    control,
    name: ["template", "senderName", "subject"],
  });
  const fields = templates[template]?.fields ?? [];

  function clearTemplateFields() {
    setValue("fields", {});
    clearErrors("fields");
  }

  function applyProfile(id: string) {
    const profile = getOptions("profiles").find((entry) => entry.id === id);
    clearTemplateFields();
    for (const { name, profileField, tab } of composeSettings) {
      setValue(name, getProfileValue(profile, profileField, tab));
      clearErrors(name);
    }
    clearErrors(["customName", "customSubject"]);
    setPreviewSubmitted(false);
  }

  return (
    <ComponentCard title="Send Email" variant="seamless">
      <form
        className="space-y-6"
        noValidate
        onChange={() => setPreviewSubmitted(false)}
        onSubmit={handleSubmit(() => setPreviewSubmitted(true))}
      >
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          <ComposeSelect
            control={control}
            name="profile"
            label="Profile"
            options={getOptions("profiles")}
            optional
            onChange={applyProfile}
          />
          {composeSettings.map((setting) => {
            const { name, label, tab } = setting;
            const custom = "custom" in setting ? setting.custom : undefined;
            const showCustom =
              (name === "senderName" && senderName === otherOption) ||
              (name === "subject" && subject === otherOption);
            const options = getOptions(tab);
            return (
              <div key={name} className="space-y-3">
                <ComposeSelect
                  control={control}
                  name={name}
                  label={label}
                  options={
                    custom
                      ? [...options, { id: otherOption, name: "Other" }]
                      : options
                  }
                  optional={name === "replyTo"}
                  onChange={() => {
                    setPreviewSubmitted(false);
                    if (name === "template") clearTemplateFields();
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
          <Field data-invalid={Boolean(errors.recipient)}>
            <FieldLabel htmlFor="compose-recipient">
              To Email <span className="text-red-500">*</span>
            </FieldLabel>
            <Input
              id="compose-recipient"
              type="email"
              placeholder="recipient@example.com"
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
          {previewSubmitted && (
            <p
              role="status"
              className="text-sm text-gray-500 dark:text-gray-400"
            >
              Form validated. Email delivery is pending backend integration.
            </p>
          )}
          <Button type="submit" variant="outline" size="lg">
            <SendIcon aria-hidden />
            Send Email
          </Button>
        </div>
      </form>
    </ComponentCard>
  );
}
