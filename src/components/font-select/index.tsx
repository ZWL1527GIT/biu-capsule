import React, { useEffect, useState } from "react";

import { Autocomplete, AutocompleteItem } from "@heroui/react";

import { defaultAppSettings } from "@shared/settings/app-settings";

export interface FontSelectProps {
  value?: string;
  onChange: (value: string) => void;
  className?: string;
  popoverClassName?: string;
}

export default function FontSelect({ value = defaultAppSettings.fontFamily, onChange, className, popoverClassName }: FontSelectProps) {
  const [fonts, setFonts] = useState<Partial<IFontInfo>[]>([]);

  const getFonts = async () => {
    const fonts = await window.electron.getFonts();
    setFonts([{ name: "系统默认", familyName: defaultAppSettings.fontFamily }, ...fonts]);
  };

  useEffect(() => {
    getFonts();
  }, []);

  const selectedValue = value === "system-default" ? "system-ui" : value;

  return (
    <Autocomplete
      aria-label="选择字体"
      placeholder="选择字体"
      selectedKey={selectedValue}
      onSelectionChange={key => {
        if (key) onChange(String(key));
      }}
      defaultItems={fonts}
      className={className}
      popoverProps={{ className: popoverClassName }}
      listboxProps={{
        color: "primary",
        hideSelectedIcon: true,
      }}
    >
      {font => (
        <AutocompleteItem key={font.familyName ?? "system-ui"} style={{ fontFamily: font.familyName }}>
          {font.name}
        </AutocompleteItem>
      )}
    </Autocomplete>
  );
}
