import React, { useState } from "react";

import { Input } from "@heroui/react";
import { RiCloseCircleFill } from "@remixicon/react";

import { formatElectronAcceleratorForDisplay, mapKeyToElectronAccelerator } from "@/common/utils/shortcut";

interface ShortcutRecorderProps {
  value: string;
  ariaLabel?: string;
  isDisabled?: boolean;
  isInvalid?: boolean;
  errorMessage?: string;
  onChange: (value: string) => void;
}

const ShortcutKeyInput = ({ value, ariaLabel, onChange, isDisabled, isInvalid, errorMessage }: ShortcutRecorderProps) => {
  const [focused, setFocused] = useState(false);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    e.preventDefault();

    if (e.key === "Backspace" || e.key === "Delete") {
      onChange("");
      return;
    }

    if (e.key === "Escape") {
      (e.currentTarget as HTMLElement).blur();
      return;
    }

    const shortcut = mapKeyToElectronAccelerator(e);
    if (shortcut) {
      onChange(shortcut);
    }
  };

  return (
    <Input
      aria-label={ariaLabel}
      value={formatElectronAcceleratorForDisplay(value)}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      onKeyDown={handleKeyDown}
      color={focused ? "primary" : isInvalid ? "danger" : "default"}
      endContent={
        !isDisabled && value ? (
          <button type="button" aria-label="清除快捷键" onClick={() => onChange("")} className="text-default-500 hover:text-foreground">
            <RiCloseCircleFill size={16} />
          </button>
        ) : null
      }
      isDisabled={isDisabled}
      isInvalid={isInvalid}
      errorMessage={errorMessage}
      classNames={{
        innerWrapper: "cursor-pointer select-none",
        input: "cursor-pointer select-none",
      }}
      readOnly
    />
  );
};

export default ShortcutKeyInput;
