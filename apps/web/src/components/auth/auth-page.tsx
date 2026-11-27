import { type ReactNode, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { cn } from "@/lib/cn";
import { useInstitucionStore } from "@/store/institucion";
import { AuthBrandPanel } from "./auth-brand-panel";
import { hasAuthEntered, markAuthEntered } from "./auth-entrance";
import "./auth-page.css";

type AuthPageProps = {
  title: string;
  description?: ReactNode;
  notice?: ReactNode;
  children?: ReactNode;
};

export function AuthPage({
  title,
  description,
  notice,
  children,
}: AuthPageProps) {
  const { t } = useTranslation();
  const [isEntering] = useState(() => !hasAuthEntered());
  const configuredFooter = useInstitucionStore((s) => s.pie);

  useEffect(markAuthEntered, []);

  return (
    <div
      className={cn(
        "min-h-dvh w-full overflow-x-clip bg-background text-foreground flex flex-col lg:grid lg:grid-cols-[minmax(0,46%)_minmax(0,54%)] xl:grid-cols-[minmax(0,47%)_minmax(0,53%)]",
        isEntering && "motion-shell-enter",
      )}
    >
      <AuthBrandPanel />

      <main className="flex min-w-0 flex-1 flex-col justify-between px-5 py-6 sm:px-8 sm:py-10 lg:px-12 lg:py-10 xl:px-16">
        <div
          className={cn(
            "my-auto mx-auto w-full max-w-[400px] sm:max-w-[440px] lg:max-w-[400px]",
            isEntering && "motion-shell-rise",
          )}
        >
          <div className="auth-form-card sm:rounded-2xl sm:border sm:border-border/80 sm:bg-card sm:px-8 sm:py-8 sm:shadow-sm lg:rounded-none lg:border-0 lg:bg-transparent lg:p-0 lg:shadow-none">
            <div className="space-y-1.5">
              <h1 className="text-[1.5rem] font-semibold tracking-tight leading-tight text-foreground sm:text-[1.65rem]">
                {title}
              </h1>
              {description ? (
                <p className="text-sm leading-relaxed text-muted-foreground">
                  {description}
                </p>
              ) : null}
            </div>

            {notice ? <div className="mt-5 space-y-3">{notice}</div> : null}

            {children ? <div className="mt-6">{children}</div> : null}
          </div>
        </div>

        <p className="mt-8 text-center text-xs text-muted-foreground/75">
          {configuredFooter.trim() ||
            t("auth:institutional.footerLine", {
              defaultValue: "Uso oficial",
            })}
        </p>
      </main>
    </div>
  );
}
