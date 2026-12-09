import { useState } from "react";
import { useFieldArray, useWatch, type UseFormReturn } from "react-hook-form";
import type { TemplateFormData } from "./schema";

function signature({ key, label, type, maxCharacters, required }: TemplateFormData["fields"][number]) {
  return JSON.stringify([key.trim(), label.trim(), type, maxCharacters, required]);
}

export function useConfirmedFields({ control, getValues, setError, trigger }: UseFormReturn<TemplateFormData>) {
  const { fields, append, remove } = useFieldArray({ control, name: "fields" });
  const definitions = useWatch({ control, name: "fields" });
  const [confirmed, setConfirmed] = useState(() => new Map(fields.map((field) => [field.id, signature(field)])));
  const added = fields.map((field, index) => Boolean(definitions[index] && confirmed.get(field.id) === signature(definitions[index])));

  async function add(index: number) {
    const path = `fields.${index}` as const;
    const id = fields[index].id;
    const current = getValues(path);
    if (!await trigger(path, { shouldFocus: true })) return false;
    if (getValues("fields").some((field, position) => position !== index && field.key.trim() === current.key.trim())) {
      setError(`${path}.key`, { type: "validate", message: "Use a unique field key." }, { shouldFocus: true });
      return false;
    }
    setConfirmed((previous) => new Map(previous).set(id, signature(current)));
    return true;
  }

  return { fields, append, remove, added, add, confirmedFields: definitions.filter((_, index) => added[index]) };
}
