import type { OptionMenuItem } from "@/components/common/option-menu/option-menu-item";
import { UnassignedAvatar } from "@/components/common/unassigned-avatar";
import { ResponsableAvatar } from "@/components/responsable-avatar";
import { formatPersonaNombre } from "@/lib/persona-nombre";

type AssignableMember = {
  id: string;
  name?: string | null;
  nombres?: string | null;
  apellidos?: string | null;
  email?: string | null;
  fotoUrl?: string | null;
  image?: string | null;
  cedula?: string | null;
  grado?: string | null;
  componente?: string | null;
  unidad?: string | null;
};

export function assigneeMenuOptions(
  members: AssignableMember[],
  current: string | null | undefined,
  unassignedLabel: string,
): OptionMenuItem[] {
  return [
    {
      value: "",
      label: unassignedLabel,
      icon: <UnassignedAvatar className="size-4 text-[8px]" />,
      selected: current !== undefined && !current,
      ...(current !== null ? { pinned: true } : {}),
    },
    ...members.map((member) => {
      const displayName = formatPersonaNombre({
        grado: member.grado,
        apellidos: member.apellidos,
        nombres: member.nombres,
        nombreCompleto: member.name || member.email || "",
        cedula: member.cedula,
        sinGrado: true,
        tieneCedula: Boolean(
          member.cedula || member.grado || member.apellidos || member.nombres,
        ),
      }).display;

      return {
        value: member.id,
        label: displayName || member.name || member.email || "",
        hint: member.grado || undefined,
        icon: (
          <ResponsableAvatar
            size="xs"
            userId={member.id}
            name={member.name}
            nombres={member.nombres}
            apellidos={member.apellidos}
            fotoUrl={member.fotoUrl}
            image={member.image}
            cedula={member.cedula}
            grado={member.grado}
            componente={member.componente}
            unidad={member.unidad}
            className="size-4 text-[8px]"
          />
        ),
        selected: member.id === current,
      };
    }),
  ];
}
