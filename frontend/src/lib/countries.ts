export type CountryOption = {
  value: string;
  label: string;
};

// Canonical ISO 3166-1 alpha-2 country list in Albanian (Albania and Kosovo first).
export const COUNTRIES: CountryOption[] = [
  { value: "AL", label: "Shqipëri" },
  { value: "XK", label: "Kosovë" },
  { value: "MK", label: "Maqedoni e Veriut" },
  { value: "ME", label: "Mali i Zi" },
  { value: "IT", label: "Itali" },
  { value: "GR", label: "Greqi" },
  { value: "DE", label: "Gjermani" },
  { value: "CH", label: "Zvicër" },
  { value: "AT", label: "Austri" },
  { value: "FR", label: "Francë" },
  { value: "GB", label: "Mbretëria e Bashkuar" },
  { value: "ES", label: "Spanjë" },
  { value: "PT", label: "Portugali" },
  { value: "NL", label: "Holandë" },
  { value: "BE", label: "Belgjikë" },
  { value: "LU", label: "Luksemburg" },
  { value: "IE", label: "Irlandë" },
  { value: "DK", label: "Danimarkë" },
  { value: "SE", label: "Suedi" },
  { value: "NO", label: "Norvegji" },
  { value: "FI", label: "Finlandë" },
  { value: "IS", label: "Islandë" },
  { value: "PL", label: "Poloni" },
  { value: "CZ", label: "Çeki" },
  { value: "SK", label: "Sllovaki" },
  { value: "HU", label: "Hungari" },
  { value: "RO", label: "Rumani" },
  { value: "BG", label: "Bullgari" },
  { value: "HR", label: "Kroaci" },
  { value: "SI", label: "Slloveni" },
  { value: "BA", label: "Bosnjë dhe Hercegovinë" },
  { value: "RS", label: "Serbi" },
  { value: "UA", label: "Ukrainë" },
  { value: "MD", label: "Moldavi" },
  { value: "EE", label: "Estoni" },
  { value: "LV", label: "Letoni" },
  { value: "LT", label: "Lituani" },
  { value: "CY", label: "Qipro" },
  { value: "MT", label: "Maltë" },
  { value: "TR", label: "Turqi" },
  { value: "US", label: "Shtetet e Bashkuara" },
  { value: "CA", label: "Kanada" },
  { value: "AU", label: "Australi" },
  { value: "NZ", label: "Zelanda e Re" },
  { value: "JP", label: "Japoni" },
  { value: "KR", label: "Koreja e Jugut" },
  { value: "CN", label: "Kinë" },
  { value: "AE", label: "Emiratet e Bashkuara Arabe" },
  { value: "SA", label: "Arabia Saudite" },
  { value: "BR", label: "Brazil" },
  { value: "MX", label: "Meksikë" },
  { value: "AR", label: "Argjentinë" },
];

export const COUNTRY_CODES = new Set(COUNTRIES.map((c) => c.value));

export function countryLabel(code: string | null | undefined): string {
  if (!code) return "";
  const upper = code.trim().toUpperCase();
  return COUNTRIES.find((c) => c.value === upper)?.label ?? upper;
}
