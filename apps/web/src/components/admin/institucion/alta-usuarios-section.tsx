import { type FormEvent, useEffect, useId, useMemo, useState } from "react";
import { SettingsCard } from "@/components/settings/settings-card";
import { SettingsRow } from "@/components/settings/settings-row";
import { SettingsSection } from "@/components/settings/settings-section";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectItem,
  SelectPopup,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { AdminInstitucionPayload } from "@/fetchers/admin/institucion";
import { useUpdateAdminInstitucion } from "@/hooks/mutations/admin/use-admin-institucion";

const NONE_WORKSPACE_VALUE = "__none__";

const DEFAULT_WORKSPACE_ROLE_OPTIONS = [
  { value: "member", label: "Miembro (estándar)" },
  { value: "viewer", label: "Solo lectura" },
  { value: "responsable", label: "Responsable" },
  { value: "consulta", label: "Consulta" },
  { value: "secretaria", label: "Secretaría" },
] as const;

type Props = {
  altaUsuarios: AdminInstitucionPayload["altaUsuarios"];
  espaciosDisponibles: AdminInstitucionPayload["espaciosDisponibles"];
};

export function AltaUsuariosSection({
  altaUsuarios,
  espaciosDisponibles,
}: Props) {
  const baseId = useId();
  const update = useUpdateAdminInstitucion();

  const [espacioId, setEspacioId] = useState<string>(
    altaUsuarios.espacioPorDefectoId ?? NONE_WORKSPACE_VALUE,
  );
  const [rolEspacio, setRolEspacio] = useState<string>(
    altaUsuarios.rolEspacioPorDefecto || "member",
  );

  useEffect(() => {
    setEspacioId(altaUsuarios.espacioPorDefectoId ?? NONE_WORKSPACE_VALUE);
    setRolEspacio(altaUsuarios.rolEspacioPorDefecto || "member");
  }, [altaUsuarios]);

  const workspaceItems = useMemo(() => {
    const items: Record<string, string> = {
      [NONE_WORKSPACE_VALUE]: "Sin espacio por defecto",
    };
    for (const ws of espaciosDisponibles) {
      items[ws.id] = ws.name;
    }
    return items;
  }, [espaciosDisponibles]);

  const roleItems = useMemo(() => {
    const items: Record<string, string> = {};
    for (const option of DEFAULT_WORKSPACE_ROLE_OPTIONS) {
      items[option.value] = option.label;
    }
    return items;
  }, []);

  const normalizedEspacioId =
    espacioId === NONE_WORKSPACE_VALUE ? null : espacioId;
  const dirty =
    normalizedEspacioId !== altaUsuarios.espacioPorDefectoId ||
    rolEspacio !== altaUsuarios.rolEspacioPorDefecto;

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    update.mutate({
      altaUsuarios: {
        espacioPorDefectoId: normalizedEspacioId,
        rolEspacioPorDefecto: rolEspacio,
      },
    });
  };

  return (
    <SettingsSection
      title="Alta de usuarios"
      description="Espacio de trabajo y rol preseleccionados automáticamente al crear usuarios nuevos desde Administración."
    >
      <form onSubmit={handleSubmit}>
        <SettingsCard>
          <SettingsRow
            stack
            title={
              <Label htmlFor={`${baseId}-default-workspace`}>
                Espacio por defecto para usuarios nuevos
              </Label>
            }
            description="Se preselecciona al crear un usuario por cédula. Evita que el usuario entre a un espacio personal vacío."
          >
            <Select
              items={workspaceItems}
              value={espacioId}
              onValueChange={(next) => {
                if (typeof next === "string") setEspacioId(next);
              }}
            >
              <SelectTrigger
                id={`${baseId}-default-workspace`}
                className="min-h-11 w-full sm:w-96 xl:min-h-8"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectPopup>
                <SelectItem value={NONE_WORKSPACE_VALUE}>
                  Sin espacio por defecto
                </SelectItem>
                {espaciosDisponibles.map((ws) => (
                  <SelectItem key={ws.id} value={ws.id}>
                    {ws.name}
                  </SelectItem>
                ))}
              </SelectPopup>
            </Select>
          </SettingsRow>

          <SettingsRow
            stack
            title={
              <Label htmlFor={`${baseId}-default-role`}>
                Rol por defecto en el espacio
              </Label>
            }
            description="Solo roles operativos o de consulta (nunca Ministro, Jefe de Despacho ni Administrador)."
          >
            <div className="flex w-full flex-wrap items-center gap-2 sm:w-96">
              <Select
                items={roleItems}
                value={rolEspacio}
                onValueChange={(next) => {
                  if (typeof next === "string") setRolEspacio(next);
                }}
              >
                <SelectTrigger
                  id={`${baseId}-default-role`}
                  className="min-h-11 flex-1 xl:min-h-8"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectPopup>
                  {DEFAULT_WORKSPACE_ROLE_OPTIONS.map((option) => (
                    <SelectItem key={option.value} value={option.value}>
                      {option.label}
                    </SelectItem>
                  ))}
                </SelectPopup>
              </Select>
              <Button
                type="submit"
                size="sm"
                className="min-h-11 xl:min-h-8"
                disabled={!dirty || update.isPending}
              >
                {update.isPending ? "Guardando..." : "Guardar"}
              </Button>
            </div>
          </SettingsRow>
        </SettingsCard>
      </form>
    </SettingsSection>
  );
}
