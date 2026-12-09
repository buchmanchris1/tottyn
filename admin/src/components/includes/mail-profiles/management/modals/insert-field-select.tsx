import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export default function InsertFieldSelect({ fields, disabled, onInsert }: {
  fields: { key: string; label: string }[];
  disabled?: boolean;
  onInsert: (key: string) => void;
}) {
  return (
    <Select value={null} disabled={disabled || !fields.length}
      onValueChange={(key) => { if (key) onInsert(key); }}>
      <SelectTrigger aria-label="Insert field" size="sm" className="w-auto max-w-full enabled:border-gray-300 enabled:[&_[data-slot=select-value]]:text-gray-700 dark:enabled:border-gray-700 dark:enabled:[&_[data-slot=select-value]]:text-gray-300">
        <SelectValue placeholder="Insert field" />
      </SelectTrigger>
      <SelectContent>
        {fields.map(({ key, label }) => <SelectItem key={key} value={key.trim()}>{label.trim()}</SelectItem>)}
      </SelectContent>
    </Select>
  );
}
