import { Extension } from "@tiptap/react";

export const maxParagraphIndent = 4;

export const ParagraphIndent = Extension.create({
  name: "paragraphIndent",
  addGlobalAttributes() {
    return [
      {
        types: ["paragraph", "heading"],
        attributes: {
          indent: {
            default: 0,
            parseHTML: (element) =>
              Math.min(
                maxParagraphIndent,
                Math.max(
                  0,
                  Number.parseInt(element.dataset.indent ?? "", 10) || 0,
                ),
              ),
            renderHTML: ({ indent }) =>
              indent
                ? {
                    "data-indent": indent,
                    style: `margin-inline-start: ${indent}rem`,
                  }
                : {},
          },
        },
      },
    ];
  },
});
