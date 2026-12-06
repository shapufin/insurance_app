import { newPresetField, type DraftField } from "./draft";

export type FormTemplateId = "blank" | "auto" | "home" | "health" | "travel";

export type FormTemplate = {
  id: FormTemplateId;
  defaultTitle: string;
  buildFields: () => DraftField[];
};

// Two fields share a row: six columns each on the 12-column grid.
function pairFields(first: DraftField, second: DraftField, rowKey: string): DraftField[] {
  return [
    { ...first, row_key: rowKey, col_span: 6 },
    { ...second, row_key: rowKey, col_span: 6 },
  ];
}

function standardApplicantFields(): DraftField[] {
  const [emri, mbiemri] = pairFields(
    newPresetField("emri"),
    newPresetField("mbiemri"),
    "r-emri-mbiemri",
  );
  const [email, country] = pairFields(
    newPresetField("email"),
    newPresetField("country"),
    "r-email-shteti",
  );
  return [emri, mbiemri, email, country];
}

export const FORM_TEMPLATES: FormTemplate[] = [
  {
    id: "blank",
    defaultTitle: "",
    buildFields: () => [],
  },
  {
    id: "auto",
    defaultTitle: "Sigurimi Auto",
    buildFields: () => [
      ...standardApplicantFields(),
      {
        uid: "tpl-auto-plate",
        id: null,
        field_key: "targa_e_automjetit",
        label: "Targa e automjetit",
        field_type: "text",
        required: true,
        is_active: true,
        row_key: "",
        col_span: 12,
        price_delta: null,
        options: [],
      },
      {
        uid: "tpl-auto-tier",
        id: null,
        field_key: "kategoria_e_mbulimit",
        label: "Kategoria e mbulimit",
        field_type: "price_tier",
        required: true,
        is_active: true,
        row_key: "",
        col_span: 12,
        price_delta: null,
        options: [
          { value: "baze", label: "Bazë", price_delta: "120.00", price_multiplier: null },
          { value: "kasko_plus", label: "Kasko Plus", price_delta: "260.00", price_multiplier: null },
        ],
      },
    ],
  },
  {
    id: "home",
    defaultTitle: "Sigurimi i Shtëpisë",
    buildFields: () => [
      ...standardApplicantFields(),
      {
        uid: "tpl-home-address",
        id: null,
        field_key: "adresa_e_prones",
        label: "Adresa e pronës",
        field_type: "text",
        required: true,
        is_active: true,
        row_key: "",
        col_span: 12,
        price_delta: null,
        options: [],
      },
      {
        uid: "tpl-home-value",
        id: null,
        field_key: "vlera_e_prones",
        label: "Vlera e pronës (EUR)",
        field_type: "number",
        required: true,
        is_active: true,
        row_key: "",
        col_span: 12,
        price_delta: null,
        options: [],
      },
      {
        uid: "tpl-home-tier",
        id: null,
        field_key: "paketa_e_prones",
        label: "Paketa e mbulesës",
        field_type: "price_tier",
        required: true,
        is_active: true,
        row_key: "",
        col_span: 12,
        price_delta: null,
        options: [
          { value: "standard", label: "Standard", price_delta: "95.00", price_multiplier: null },
          { value: "komplet", label: "Komplet", price_delta: "180.00", price_multiplier: null },
        ],
      },
    ],
  },
  {
    id: "health",
    defaultTitle: "Sigurimi Shëndetësor",
    buildFields: () => {
      const [emri, mbiemri] = pairFields(
        newPresetField("emri"),
        newPresetField("mbiemri"),
        "r-emri-mbiemri",
      );
      const [email, phone] = pairFields(
        newPresetField("email"),
        newPresetField("phone"),
        "r-email-telefon",
      );
      return [
        emri,
        mbiemri,
        email,
        phone,
        newPresetField("country"),
        {
          uid: "tpl-health-dob",
          id: null,
          field_key: "data_e_lindjes",
          label: "Data e lindjes",
          field_type: "date",
          required: true,
          is_active: true,
          row_key: "",
          col_span: 12,
          price_delta: null,
          options: [],
        },
        {
          uid: "tpl-health-tier",
          id: null,
          field_key: "plani_shendetesor",
          label: "Plani shëndetësor",
          field_type: "price_tier",
          required: true,
          is_active: true,
          row_key: "",
          col_span: 12,
          price_delta: null,
          options: [
            { value: "individual", label: "Individual", price_delta: "140.00", price_multiplier: null },
            { value: "familjar", label: "Familjar", price_delta: "320.00", price_multiplier: null },
          ],
        },
      ];
    },
  },
  {
    id: "travel",
    defaultTitle: "Sigurimi i Udhëtimit",
    buildFields: () => [
      ...standardApplicantFields(),
      {
        uid: "tpl-travel-dest",
        id: null,
        field_key: "destinacioni",
        label: "Destinacioni",
        field_type: "text",
        required: true,
        is_active: true,
        row_key: "",
        col_span: 12,
        price_delta: null,
        options: [],
      },
      {
        uid: "tpl-travel-date",
        id: null,
        field_key: "data_e_nisjes",
        label: "Data e nisjes",
        field_type: "date",
        required: true,
        is_active: true,
        row_key: "",
        col_span: 12,
        price_delta: null,
        options: [],
      },
      {
        uid: "tpl-travel-tier",
        id: null,
        field_key: "paketa_udhetimit",
        label: "Paketa e udhëtimit",
        field_type: "price_tier",
        required: true,
        is_active: true,
        row_key: "",
        col_span: 12,
        price_delta: null,
        options: [
          { value: "shengen", label: "Schengen", price_delta: "25.00", price_multiplier: null },
          { value: "boteror", label: "Botëror", price_delta: "55.00", price_multiplier: null },
        ],
      },
    ],
  },
];
