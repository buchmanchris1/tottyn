"use client";

import { Spinner } from "@/components/ui/spinner";
import { shakeInvalidInputs } from "@/utils/shake-invalid-inputs";
import toast from "react-hot-toast";
import { AuthRequestError, authRequest, redirectAfterAuth } from "@/utils/auth-client";
import { Button } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group";
import { IoEyeOff as EyeCloseIcon, IoEye as EyeIcon } from "react-icons/io5";
import { useRef, useState } from "react";
import { useForm } from "react-hook-form";
type LoginFormData = { username: string; password: string };

export default function LoginFormFields() {
  const [showPassword, setShowPassword] = useState(false);

  const [invalidFields, setInvalidFields] = useState<string[]>([]);
  const formRef = useRef<HTMLFormElement>(null);

  const {
    register,
    handleSubmit,
    formState: { isSubmitting },
  } = useForm<LoginFormData>({
    defaultValues: {
      username: "",
      password: "",
    },
  });

  const handleFormSubmit = async (data: LoginFormData) => {
    try {
      await authRequest("login", "POST", data);
      redirectAfterAuth("login");
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Could not log in. Try again.",
      );
      if (error instanceof AuthRequestError && error.status === 401) {
        const missing = Object.entries(data).filter(([, value]) => !value.trim()).map(([field]) => field);
        const invalid = missing.length ? missing : ["username", "password"];
        setInvalidFields(invalid);
        shakeInvalidInputs(Array.from(formRef.current?.querySelectorAll<HTMLElement>("[data-credential-input]") ?? [])
          .filter((input) => invalid.includes(input.dataset.credentialInput ?? "")));
      }
    }
  };

  return (
    <form
      ref={formRef}
      onChange={({ target }) => {
        if (target instanceof HTMLInputElement) setInvalidFields((current) => current.filter((field) => field !== target.name));
      }}
      onSubmit={(event) => void handleSubmit(handleFormSubmit)(event)}
      className="space-y-5"
      noValidate
    >
      <Field data-invalid={invalidFields.includes("username")}>
        <FieldLabel className="mb-1.5 block">
          {"Username"} <span className="text-red-500">*</span>
        </FieldLabel>
        <Input
          data-credential-input="username"
          {...register("username")}
          type="text"
          autoComplete="username"
          placeholder={"Enter your username"}
          aria-invalid={invalidFields.includes("username") || undefined}
        />
      </Field>

      <Field data-invalid={invalidFields.includes("password")}>
        <FieldLabel className="mb-1.5 block">
          Password <span className="text-red-500">*</span>
        </FieldLabel>
        <InputGroup data-credential-input="password">
          <InputGroupInput
            {...register("password")}
            type={showPassword ? "text" : "password"}
            autoComplete="current-password"
            placeholder="Enter your password"
            aria-invalid={invalidFields.includes("password") || undefined}
          />
          <InputGroupAddon align="inline-end">
            <InputGroupButton
              size="icon-xs"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? "Hide password" : "Show password"}
              className="text-gray-500 dark:text-gray-400"
            >
              {showPassword ? (
                <EyeIcon size={20} className="text-current" />
              ) : (
                <EyeCloseIcon size={20} className="text-current" />
              )}
            </InputGroupButton>
          </InputGroupAddon>
        </InputGroup>
      </Field>

      <div>
        <Button
          className="w-full"
          size="lg"
          type="submit"
          disabled={isSubmitting}
          aria-busy={isSubmitting}
          aria-label={isSubmitting ? "Logging in" : undefined}
        >
          {isSubmitting ? <Spinner aria-hidden="true" /> : "Login"}
        </Button>
      </div>
    </form>
  );
}
