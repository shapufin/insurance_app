// Parameters for every message the draft JSON importer can show. The importer stays pure: it reports a
// code and its values, and the UI renders the text in the active language from the catalogue.
// Each entry in the catalogue must exist for both Albanian (messages.ts) and English (messages.en.ts).
export type DraftErrorParams = {
  rootShape: undefined;
  rootExtraKeys: { keys: string };
  fieldsNotList: undefined;
  tooManyFields: { max: number };
  notObject: undefined;
  extraAttributes: { keys: string };
  unsupportedType: { type: string };
  labelLength: undefined;
  labelNoCharacters: undefined;
  idNotPositive: undefined;
  idForeign: { id: number };
  idRepeated: { id: number };
  fieldKeyImmutable: { key: string };
  fieldKeyInvalid: { key: string };
  fieldKeyDuplicate: { key: string };
  requiredNotBoolean: undefined;
  activeNotBoolean: undefined;
  rowKeyInvalid: undefined;
  colSpanInvalid: undefined;
  unrowedNotFullWidth: undefined;
  priceNotText: undefined;
  priceInvalid: { raw: string };
  optionsCount: { max: number };
  optionNotObject: { n: number };
  optionExtraAttributes: { n: number; keys: string };
  optionValueMissing: { n: number };
  optionValueRepeated: { value: string };
  optionLabelMissing: { n: number };
  optionPriceInvalid: { value: string };
  optionMultiplierInvalid: { value: string };
  optionDurationInvalid: { value: string };
  typeNoOptions: { type: string };
  rowsNotContiguous: undefined;
  rowOverflow: undefined;
};

export type DraftErrorCode = keyof DraftErrorParams;

export type DraftErrorCatalogue = {
  [K in DraftErrorCode]: DraftErrorParams[K] extends undefined
    ? () => string
    : (params: DraftErrorParams[K]) => string;
};

export type DraftJsonCopy = {
  parseError: string;
  fieldPrefix: (n: number) => string;
  errors: DraftErrorCatalogue;
};
