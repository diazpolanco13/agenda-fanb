import { INSTANCE_ROLE_NAME_PATTERN } from "@kaneo/permissions";
import { type FormEvent, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogClose,
  DialogFooter,
  DialogHeader,
  DialogPanel,
  DialogPopup,
  DialogTitle,
} from "@/components/ui/dialog";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import type { AdminRole, AdminRoleValues } from "@/fetchers/admin/role-types";
import useCreateAdminRole from "@/hooks/mutations/admin/use-create-admin-role";
import useUpdateAdminRole from "@/hooks/mutations/admin/use-update-admin-role";
import { RolePermissionFields } from "./role-permission-fields";

type RoleDialogProps = {
  open: boolean;
  /** The role to edit, or null to create one. */
  role: AdminRole | null;
  onOpenChange: (open: boolean) => void;
};

const EMPTY_VALUES: AdminRoleValues = {
  name: "",
  permissions: [],
  veConfidencial: false,
  apruebaOrdenes: false,
  recibeEscalamiento: false,
  restringidoAAsignadas: false,
};

const CAPABILITY_OPTIONS: Array<{
  key:
    | "veConfidencial"
    | "apruebaOrdenes"
    | "recibeEscalamiento"
    | "restringidoAAsignadas";
  labelKey: string;
}> = [
  {
    key: "veConfidencial",
    labelKey: "settings:adminRoles.capabilities.veConfidencial",
  },
  {
    key: "apruebaOrdenes",
    labelKey: "settings:adminRoles.capabilities.apruebaOrdenes",
  },
  {
    key: "recibeEscalamiento",
    labelKey: "settings:adminRoles.capabilities.recibeEscalamiento",
  },
  {
    key: "restringidoAAsignadas",
    labelKey: "settings:adminRoles.capabilities.restringidoAAsignadas",
  },
];

export function RoleDialog({ open, role, onOpenChange }: RoleDialogProps) {
  const { t } = useTranslation();
  // The parent remounts the dialog for each role it opens.
  const [values, setValues] = useState<AdminRoleValues>(() =>
    role
      ? {
          name: role.name,
          permissions: role.permissions,
          veConfidencial: role.veConfidencial,
          apruebaOrdenes: role.apruebaOrdenes,
          recibeEscalamiento: role.recibeEscalamiento,
          restringidoAAsignadas: role.restringidoAAsignadas,
        }
      : EMPTY_VALUES,
  );
  const create = useCreateAdminRole();
  const update = useUpdateAdminRole();
  const isPending = create.isPending || update.isPending;

  const name = values.name.trim();
  const isNameValid = INSTANCE_ROLE_NAME_PATTERN.test(name);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!isNameValid) return;
    const request: AdminRoleValues = {
      name,
      permissions: values.permissions,
      veConfidencial: values.veConfidencial,
      apruebaOrdenes: values.apruebaOrdenes,
      recibeEscalamiento: values.recibeEscalamiento,
      restringidoAAsignadas: values.restringidoAAsignadas,
    };
    try {
      if (role) await update.mutateAsync({ roleId: role.id, ...request });
      else await create.mutateAsync(request);
      onOpenChange(false);
    } catch {
      return;
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!isPending) onOpenChange(next);
      }}
    >
      <DialogPopup className="sm:max-w-md">
        <form className="contents" onSubmit={handleSubmit}>
          <DialogHeader>
            <DialogTitle>
              {role
                ? t("settings:adminRoles.dialog.editTitle")
                : t("settings:adminRoles.dialog.createTitle")}
            </DialogTitle>
          </DialogHeader>
          <DialogPanel>
            <div className="flex flex-col gap-5">
              <Field>
                <FieldLabel htmlFor="admin-role-name">
                  {t("settings:adminRoles.dialog.name")}
                </FieldLabel>
                <Input
                  id="admin-role-name"
                  name="name"
                  required
                  autoComplete="off"
                  maxLength={32}
                  placeholder="support"
                  className="[&_input]:min-h-11 xl:[&_input]:min-h-8"
                  aria-invalid={name !== "" && !isNameValid}
                  value={values.name}
                  onChange={(event) =>
                    setValues((current) => ({
                      ...current,
                      name: event.target.value.toLowerCase(),
                    }))
                  }
                />
                {name !== "" && !isNameValid ? (
                  <p className="text-xs text-destructive-foreground">
                    {t("settings:adminRoles.dialog.nameHint")}
                  </p>
                ) : null}
              </Field>
              <fieldset className="flex flex-col gap-2">
                <legend className="mb-1 text-xs font-medium text-muted-foreground">
                  {t("settings:adminRoles.groups.capabilities")}
                </legend>
                {CAPABILITY_OPTIONS.map((cap) => {
                  const id = `admin-role-cap-${cap.key}`;
                  return (
                    <label
                      key={cap.key}
                      htmlFor={id}
                      className="flex items-center gap-2 text-sm"
                    >
                      <Checkbox
                        id={id}
                        checked={values[cap.key]}
                        disabled={isPending}
                        onCheckedChange={(checked) =>
                          setValues((current) => ({
                            ...current,
                            [cap.key]: checked,
                          }))
                        }
                      />
                      {t(cap.labelKey)}
                    </label>
                  );
                })}
              </fieldset>
              <RolePermissionFields
                value={values.permissions}
                disabled={isPending}
                onChange={(permissions) =>
                  setValues((current) => ({ ...current, permissions }))
                }
              />
            </div>
          </DialogPanel>
          <DialogFooter>
            <DialogClose
              render={
                <Button
                  type="button"
                  variant="outline"
                  className="min-h-11 xl:min-h-8"
                />
              }
              disabled={isPending}
            >
              {t("common:actions.cancel")}
            </DialogClose>
            <Button
              type="submit"
              className="min-h-11 xl:min-h-8"
              disabled={isPending || !isNameValid}
            >
              {role
                ? t("settings:adminRoles.dialog.save")
                : t("settings:adminRoles.dialog.create")}
            </Button>
          </DialogFooter>
        </form>
      </DialogPopup>
    </Dialog>
  );
}
