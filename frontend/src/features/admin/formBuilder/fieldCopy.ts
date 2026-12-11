import type { AdminMessages } from "../../../lib/messages.en";
import type { FieldType } from "./draft";

type Catalogue = Partial<Record<string, string>>;

// Every palette type, signature included, is named in the shared message catalogues
// (admin.form.typeNames / admin.form.typeHints) in both sq and en.
export function typeLabel(m: AdminMessages, type: FieldType): string {
  return (m.admin.form.typeNames as Catalogue)[type] ?? type;
}

export function typeHint(m: AdminMessages, type: FieldType): string {
  return (m.admin.form.typeHints as Catalogue)[type] ?? "";
}
