export const otherOption = "__other__";

export const composeSettings = [
  { name: "template", label: "Template", tab: "templates" },
  { name: "senderName", label: "From Name", tab: "sender-names", custom: "customName" },
  { name: "subject", label: "Subject", tab: "subjects", custom: "customSubject" },
] as const;
