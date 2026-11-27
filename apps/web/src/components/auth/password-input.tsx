import { Eye, EyeOff, Lock } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import type { InputProps } from "@/components/ui/input";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@/components/ui/input-group";

export function PasswordInput({
  className,
  ...props
}: Omit<InputProps, "type">) {
  const { t } = useTranslation();
  const [visible, setVisible] = useState(false);

  return (
    <InputGroup className="min-h-11">
      <InputGroupAddon align="inline-start">
        <Lock className="size-4 text-muted-foreground" aria-hidden="true" />
      </InputGroupAddon>
      <InputGroupInput
        size="lg"
        type={visible ? "text" : "password"}
        className={className ?? "[&_[data-slot=input]]:h-11"}
        {...props}
      />
      <InputGroupAddon
        align="inline-end"
        className="has-[>button]:me-0 pe-0.5 xl:pe-1"
      >
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          className="size-11 shrink-0 text-muted-foreground hover:text-foreground xl:size-9"
          aria-label={
            visible
              ? t("auth:forms.hidePassword")
              : t("auth:forms.showPassword")
          }
          aria-pressed={visible}
          onClick={() => setVisible((value) => !value)}
        >
          {visible ? <EyeOff /> : <Eye />}
        </Button>
      </InputGroupAddon>
    </InputGroup>
  );
}
