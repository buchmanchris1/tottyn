"use client";

import TextAlign from "@tiptap/extension-text-align";
import { FontFamily, FontSize, TextStyle } from "@tiptap/extension-text-style";
import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import EditorToolbar from "./editor-toolbar";
import { ParagraphIndent } from "./paragraph-indent";

interface TemplateEditorProps {
  initialText: string;
  initialHtml?: string;
  fields: { key: string; label: string }[];
  disabled?: boolean;
  invalid: boolean;
  onChange: (text: string, html: string) => void;
}

export default function TemplateEditor({
  initialText,
  initialHtml,
  fields,
  disabled,
  invalid,
  onChange,
}: TemplateEditorProps) {
  const editor = useEditor({
    immediatelyRender: false,
    shouldRerenderOnTransaction: true,
    extensions: [
      StarterKit.configure({ link: { openOnClick: false } }),
      TextStyle,
      FontFamily,
      FontSize,
      ParagraphIndent,
      TextAlign.configure({ types: ["heading", "paragraph"] }),
    ],
    content: initialHtml ?? {
      type: "doc",
      content: initialText.split("\n").map((line) => ({
        type: "paragraph",
        content: line ? [{ type: "text", text: line }] : [],
      })),
    },
    editorProps: {
      attributes: {
        role: "textbox",
        "aria-label": "Email content",
        "aria-multiline": "true",
        class:
          "min-h-48 wrap-anywhere p-4 text-sm text-gray-800 outline-none dark:text-white/90 [&_a]:text-brand-600 [&_a]:underline dark:[&_a]:text-brand-400 [&_h2]:text-xl [&_h2]:font-semibold [&_h3]:text-lg [&_h3]:font-semibold [&_ol]:list-decimal [&_ul]:list-disc [&_ol]:ps-6 [&_ul]:ps-6",
      },
    },
    onUpdate: ({ editor }) =>
      onChange(editor.getText({ blockSeparator: "\n" }), editor.getHTML()),
  });

  return (
    <div
      className="min-w-0 overflow-hidden rounded-lg border border-gray-300 bg-white focus-within:border-brand-400 aria-invalid:border-red-500 dark:border-gray-700 dark:bg-gray-900 dark:focus-within:border-brand-500"
      aria-invalid={invalid}
    >
      {editor && <EditorToolbar editor={editor} fields={fields} disabled={disabled} />}
      <EditorContent editor={editor} className="min-h-48" />
    </div>
  );
}
