import SelectField, { type SelectItem } from "@/components/SelectField";
import { useTranslation } from "@/hooks/useTranslation";

interface Props {
  showSystemOption?: boolean;
}

const SYSTEM = "system";

export default function LanguageDropdown({ showSystemOption = true }: Props) {
  const {
    languages,
    language,
    resetLanguage,
    setLanguage,
    storedLanguage,
    systemLanguage,
    t,
  } = useTranslation();

  const items: SelectItem[] = [
    ...(showSystemOption
      ? [
          {
            subtitle: t("languageDevice", {
              language: systemLanguage.toUpperCase(),
            }),
            title: t("languageSystem"),
            value: SYSTEM,
          },
        ]
      : []),
    ...languages.map((option) => ({
      subtitle: option.label,
      title: option.nativeLabel,
      value: option.code,
    })),
  ];

  return (
    <SelectField
      icon="language-outline"
      items={items}
      label={t("language")}
      onSelect={(value) => {
        if (value === SYSTEM) {
          resetLanguage();
        } else {
          setLanguage(value as Parameters<typeof setLanguage>[0]);
        }
      }}
      selected={showSystemOption && storedLanguage === null ? SYSTEM : language}
    />
  );
}
