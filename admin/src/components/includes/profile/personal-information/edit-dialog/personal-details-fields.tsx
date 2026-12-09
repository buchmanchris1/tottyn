"use client";

import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { PersonalDetailsFieldsProps } from "./types";

export default function PersonalDetailsFields({
  register,
  errors,
}: PersonalDetailsFieldsProps) {
  return (
    <div className="space-y-4">
      <h3 className="text-base font-medium text-gray-800 dark:text-white/90">
        Personal Information
      </h3>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field data-invalid={Boolean(errors.firstName)}>
          <FieldLabel className="mb-1.5 block">
            First Name <span className="text-red-500">*</span>
          </FieldLabel>
          <Input
            {...register("firstName")}
            type="text"
            placeholder="Enter first name"
            aria-invalid={errors.firstName ? "true" : undefined}
          />
          <FieldError errors={[errors.firstName]} />
        </Field>

        <Field data-invalid={Boolean(errors.lastName)}>
          <FieldLabel className="mb-1.5 block">
            Last Name <span className="text-red-500">*</span>
          </FieldLabel>
          <Input
            {...register("lastName")}
            type="text"
            placeholder="Enter last name"
            aria-invalid={errors.lastName ? "true" : undefined}
          />
          <FieldError errors={[errors.lastName]} />
        </Field>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field data-invalid={Boolean(errors.username)}>
          <FieldLabel htmlFor="profile-username" className="mb-1.5 block">
            Username <span className="text-red-500">*</span>
          </FieldLabel>
          <Input
            {...register("username")}
            id="profile-username"
            aria-invalid={Boolean(errors.username) || undefined}
            autoComplete="username"
            placeholder="Enter username"
          />
          <FieldError errors={[errors.username]} />
        </Field>

        <Field data-invalid={Boolean(errors.email)}>
          <FieldLabel className="mb-1.5 block">
            Email Address <span className="text-red-500">*</span>
          </FieldLabel>
          <Input
            {...register("email")}
            type="email"
            placeholder="info@example.com"
            aria-invalid={errors.email ? "true" : undefined}
          />
          <FieldError errors={[errors.email]} />
        </Field>

      </div>
    </div>
  );
}
