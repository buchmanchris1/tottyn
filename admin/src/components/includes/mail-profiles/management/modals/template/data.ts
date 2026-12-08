import type { TemplateFieldData, TemplateFormData } from "./schema";

export const emptyField: TemplateFieldData = {
  key: "",
  label: "",
  type: "Text",
  maxCharacters: "",
  required: false,
};

function field(key: string, label: string): TemplateFieldData {
  return { ...emptyField, key, label, required: true };
}

const draft = { name: "", fields: [], body: "" } satisfies TemplateFormData;

export const templates: Record<string, TemplateFormData> = {
  welcome: {
    ...draft,
    name: "Welcome Message",
    fields: [
      field("firstName", "First name"),
      field("company", "Company"),
      field("product", "Product"),
      field("senderName", "Sender name"),
    ],
    body: "Hi {{firstName}},\n\nWelcome to {{company}}! We are glad you are getting started with {{product}}.\n\nBest,\n{{senderName}}",
  },
  "follow-up": {
    ...draft,
    name: "Partnership Follow-up",
    fields: [
      field("firstName", "First name"),
      field("company", "Company"),
      field("senderName", "Sender name"),
    ],
    body: "Hi {{firstName}},\n\nThanks for discussing a partnership with {{company}}. I would love to hear your thoughts.\n\nBest,\n{{senderName}}",
  },
};
