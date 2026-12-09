import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  IoLink as LinkIcon,
  IoList as ListIcon,
} from "react-icons/io5";
import type { Editor } from "@tiptap/react";
import { useState, type ReactNode } from "react";
import InsertFieldSelect from "../insert-field-select";
import { maxParagraphIndent } from "./paragraph-indent";

interface ToolbarSelectProps {
  label: string;
  options: string[];
  value?: string;
  onSelect: (value: string) => void;
}

function ToolbarSelect({
  label,
  options,
  value,
  onSelect,
}: ToolbarSelectProps) {
  return (
    <Select
      value={value ?? null}
      disabled={!options.length}
      onValueChange={(next) => {
        if (next) onSelect(next);
      }}
    >
      <SelectTrigger size="sm" className="w-auto max-w-full" aria-label={label}>
        <SelectValue placeholder={label} />
      </SelectTrigger>
      <SelectContent>
        {options.map((option) => (
          <SelectItem key={option} value={option}>
            {option}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

interface EditorToolbarProps {
  editor: Editor;
  fields: { key: string; label: string }[];
  disabled?: boolean;
}

export default function EditorToolbar({ editor, fields, disabled }: EditorToolbarProps) {
  const [link, setLink] = useState<string | null>(null);
  const [linkError, setLinkError] = useState(false);
  const chain = () => editor.chain().focus();
  const font = editor.getAttributes("textStyle");
  const blockType = editor.isActive("heading") ? "heading" : "paragraph";
  const indent = Number(editor.getAttributes(blockType).indent ?? 0);
  const inList = editor.isActive("listItem");
  const alignment = ["left", "center", "right", "justify"] as const;
  const block = editor.isActive("heading", { level: 2 })
    ? "Heading"
    : editor.isActive("heading", { level: 3 })
      ? "Subheading"
      : "Paragraph";
  const controls: {
    label: string;
    content: ReactNode;
    run: () => void;
    active?: boolean;
    disabled?: boolean;
  }[] = [
    {
      label: "Bold",
      content: <strong>B</strong>,
      run: () => {
        chain().toggleBold().run();
      },
      active: editor.isActive("bold"),
    },
    {
      label: "Italic",
      content: <em>I</em>,
      run: () => {
        chain().toggleItalic().run();
      },
      active: editor.isActive("italic"),
    },
    {
      label: "Underline",
      content: <span className="underline">U</span>,
      run: () => {
        chain().toggleUnderline().run();
      },
      active: editor.isActive("underline"),
    },
    {
      label: "Strikethrough",
      content: <span className="line-through">S</span>,
      run: () => {
        chain().toggleStrike().run();
      },
      active: editor.isActive("strike"),
    },
    {
      label: "Bulleted list",
      content: <ListIcon />,
      run: () => {
        chain().toggleBulletList().run();
      },
      active: editor.isActive("bulletList"),
    },
    {
      label: "Numbered list",
      content: "1 ≡",
      run: () => {
        chain().toggleOrderedList().run();
      },
      active: editor.isActive("orderedList"),
    },
    ...alignment.map((textAlign) => ({
      label: `Align ${textAlign}`,
      content: textAlign,
      run: () => {
        chain().setTextAlign(textAlign).run();
      },
      active: editor.isActive({ textAlign }),
    })),
    {
      label: "Indent",
      content: "Indent",
      run: () => {
        if (inList) chain().sinkListItem("listItem").run();
        else
          chain()
            .updateAttributes(blockType, { indent: indent + 1 })
            .run();
      },
      disabled: inList
        ? !editor.can().sinkListItem("listItem")
        : indent >= maxParagraphIndent,
    },
    {
      label: "Outdent",
      content: "Outdent",
      run: () => {
        if (inList) chain().liftListItem("listItem").run();
        else
          chain()
            .updateAttributes(blockType, { indent: indent - 1 })
            .run();
      },
      disabled: inList ? !editor.can().liftListItem("listItem") : indent === 0,
    },
    {
      label: "Insert or edit link",
      content: <LinkIcon size={16} />,
      run: () => {
        setLink(editor.getAttributes("link").href ?? "");
        setLinkError(false);
      },
      active: editor.isActive("link"),
    },
    {
      label: "Undo",
      content: "Undo",
      run: () => {
        chain().undo().run();
      },
      disabled: !editor.can().undo(),
    },
    {
      label: "Redo",
      content: "Redo",
      run: () => {
        chain().redo().run();
      },
      disabled: !editor.can().redo(),
    },
  ];

  function applyLink() {
    const address = link?.trim() ?? "";
    if (!address) {
      chain().extendMarkRange("link").unsetLink().run();
    } else {
      try {
        const url = new URL(address);
        if (!["http:", "https:", "mailto:"].includes(url.protocol))
          throw new Error();
        chain().extendMarkRange("link").setLink({ href: address }).run();
      } catch {
        setLinkError(true);
        return;
      }
    }
    setLink(null);
  }

  return (
    <div
      role="group"
      aria-label="Email formatting"
      className="space-y-2 border-b border-gray-200 bg-gray-50 p-2 dark:border-gray-700 dark:bg-gray-800"
    >
      <div className="flex flex-wrap gap-1">
        {controls.map(({ label, content, run, active, disabled }) => (
          <Button
            key={label}
            type="button"
            variant={active ? "default" : "outline"}
            size="sm"
            aria-label={label}
            aria-pressed={active}
            title={label}
            disabled={disabled}
            onMouseDown={(event) => event.preventDefault()}
            onClick={run}
          >
            <span className="capitalize [&_svg]:size-4">{content}</span>
          </Button>
        ))}
      </div>
      <div className="flex flex-wrap gap-2">
        <ToolbarSelect
          label="Paragraph style"
          value={block}
          options={["Paragraph", "Heading", "Subheading"]}
          onSelect={(value) => {
            if (value === "Paragraph") chain().setParagraph().run();
            else
              chain()
                .setHeading({ level: value === "Heading" ? 2 : 3 })
                .run();
          }}
        />
        <ToolbarSelect
          label="Font family"
          value={font.fontFamily}
          options={[
            "Default",
            "Arial",
            "Georgia",
            "Verdana",
            "Times New Roman",
            "Courier New",
          ]}
          onSelect={(value) => {
            if (value === "Default") chain().unsetFontFamily().run();
            else chain().setFontFamily(value).run();
          }}
        />
        <ToolbarSelect
          label="Font size"
          value={font.fontSize?.replace("px", " px")}
          options={[
            "Default",
            ...[12, 14, 16, 18, 20, 24, 32].map((size) => `${size} px`),
          ]}
          onSelect={(value) => {
            if (value === "Default") chain().unsetFontSize().run();
            else chain().setFontSize(value.replace(" ", "")).run();
          }}
        />
        <InsertFieldSelect fields={fields} disabled={disabled}
          onInsert={(key) => chain().insertContent({ type: "text", text: `{{${key}}}` }).run()}
        />
      </div>
      {link !== null && (
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <Input
              className="min-w-36 flex-1"
              autoFocus
              aria-label="Link address"
              aria-invalid={linkError}
              placeholder="https://example.com"
              value={link}
              onChange={(event) => {
                setLink(event.target.value);
                setLinkError(false);
              }}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  applyLink();
                }
              }}
            />
            <Button type="button" size="sm" onClick={applyLink}>
              Apply Link
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => {
                setLink(null);
                editor.commands.focus();
              }}
            >
              Cancel
            </Button>
          </div>
          {linkError && (
            <p role="alert" className="text-sm text-red-600 dark:text-red-400">
              Enter a valid HTTP, HTTPS, or mailto address.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
