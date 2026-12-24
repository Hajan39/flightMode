import { useMemo } from "react";

import SelectField, { type SelectItem } from "@/components/SelectField";
import { POPULAR_CURRENCIES } from "@/data/currencies";
import { useTranslation } from "@/hooks/useTranslation";
import { getEffectiveCurrencies, useRatesStore } from "@/store/useRatesStore";
import { getCurrencyNames } from "@/utils/currencyName";

interface Props {
  /** What the currency is for ("From", "Home currency"…). */
  label: string;
  onSelect: (code: string) => void;
  selected: string;
}

/**
 * Currency field + searchable list, shared by the converter and the
 * onboarding / settings home currency. The list starts with the selected
 * currency, then the popular ones, then the rest by code.
 */
export default function CurrencyPicker({ label, onSelect, selected }: Props) {
  const { language, t } = useTranslation();
  const liveRates = useRatesStore((s) => s.rates);

  const items = useMemo<SelectItem[]>(() => {
    const names = getCurrencyNames(language);
    const rank = (code: string) => {
      if (code === selected) {
        return -1;
      }
      const popular = POPULAR_CURRENCIES.indexOf(code);
      return popular === -1 ? POPULAR_CURRENCIES.length : popular;
    };
    return [...getEffectiveCurrencies(liveRates)]
      .sort(
        (a, b) => rank(a.code) - rank(b.code) || a.code.localeCompare(b.code)
      )
      .map((c) => ({
        keywords: c.nameEn,
        leading: c.code,
        title: names.of(c.code, c.nameEn),
        trailing: c.symbol === c.code ? undefined : c.symbol,
        value: c.code,
      }));
  }, [language, liveRates, selected]);

  return (
    <SelectField
      items={items}
      label={label}
      onSelect={onSelect}
      searchPlaceholder={t("converterSearchCurrency")}
      selected={selected}
    />
  );
}
