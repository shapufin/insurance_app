import type { ComponentType } from "react";
import {
  CalendarDays,
  CircleDot,
  Globe,
  Hash,
  List,
  Mail,
  Minus,
  FileUp,
  ListPlus,
  Calculator,
  PenTool,
  Phone,
  Square,
  Tag,
  ToggleLeft,
  Type,
} from "lucide-react";
import type { FieldType } from "./draft";

export type FieldIcon = ComponentType<{ className?: string; "aria-hidden"?: boolean }>;

// One icon per field type, shared by the palette, the canvas cards and the add dialog.
export const FIELD_ICONS: Record<FieldType, FieldIcon> = {
  text: Type,
  email: Mail,
  phone: Phone,
  country: Globe,
  number: Hash,
  date: CalendarDays,
  boolean: ToggleLeft,
  checkbox: Square,
  select: List,
  radio: CircleDot,
  price_tier: Tag,
  signature: PenTool,
  section_divider: Minus,
  date_range: CalendarDays,
  number_stepper: Hash,
  formula_display: Calculator,
  repeatable_group: ListPlus,
  file_upload: FileUp,
  consent: Square,
};
