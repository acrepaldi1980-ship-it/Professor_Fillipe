import { t } from "@/lib/i18n";

/** Language names for the translation seal (by the short code stored with the passage). */
export const SHORT_NAMES: Record<string, string> = {
  get pt() { return t("lang.name.pt"); },
  get en() { return t("lang.name.en"); },
  get es() { return t("lang.name.es"); },
  get it() { return t("lang.name.it"); },
};
