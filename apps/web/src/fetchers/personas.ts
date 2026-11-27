import { getApiUrl } from "@/fetchers/get-api-url";
import { HttpError } from "@/lib/http-error";

export type PersonaSigefanbDto = {
  id: string;
  cedula: string;
  cedulaEnmascarada?: string;
  nacionalidad: string;
  nombreCompleto: string;
  nombres?: string | null;
  apellidos?: string | null;
  grado: string | null;
  categoria: string | null;
  componente: string | null;
  unidad: string | null;
  cargo: string | null;
  sexo: string | null;
  fotoUrl: string | null;
  insignia: string | null;
  telefono: string | null;
  correo: string | null;
  origenBd: string | null;
  userId: string | null;
  sincronizadoEn: string | null;
  createdAt: string;
  updatedAt: string;
};

export type UpsertPersonaSigefanbInput = {
  cedula?: string;
  personaToken?: string;
  workspaceId: string;
  telefono?: string | null;
  correo?: string | null;
};

export type UpsertPersonaSigefanbResponse = {
  tipo: "usuario" | "externo";
  userId: string | null;
  persona: PersonaSigefanbDto;
};

export type UpdatePersonaContactoInput = {
  telefono?: string | null;
  correo?: string | null;
  workspaceId?: string;
};

export type InvitarPersonaAgendaInput = {
  workspaceId: string;
  generarContrasenaTemporal?: boolean;
};

export type InvitarPersonaAgendaResponse = {
  created: boolean;
  user: {
    id: string;
    name: string;
    email: string;
    image: string | null;
    fotoUrl?: string | null;
    role: string | null;
    cedula: string;
    cedulaEnmascarada?: string;
    nacionalidad: string | null;
    grado: string | null;
    componente: string | null;
    unidad: string | null;
    pendiente: boolean;
  };
  persona: PersonaSigefanbDto;
  temporaryPassword?: string;
};

export async function upsertPersonaSigefanb(
  input: UpsertPersonaSigefanbInput,
): Promise<UpsertPersonaSigefanbResponse> {
  const response = await fetch(getApiUrl("/sigefanb/personas/upsert"), {
    method: "POST",
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(input),
  });

  if (!response.ok) {
    throw await HttpError.fromResponse(response);
  }

  return (await response.json()) as UpsertPersonaSigefanbResponse;
}

export async function updatePersonaContacto(
  id: string,
  input: UpdatePersonaContactoInput,
): Promise<PersonaSigefanbDto> {
  const response = await fetch(
    getApiUrl(`/sigefanb/personas/${encodeURIComponent(id)}/contacto`),
    {
      method: "PATCH",
      credentials: "include",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(input),
    },
  );

  if (!response.ok) {
    throw await HttpError.fromResponse(response);
  }

  return (await response.json()) as PersonaSigefanbDto;
}

export async function invitarPersonaAgenda(
  id: string,
  input: InvitarPersonaAgendaInput,
): Promise<InvitarPersonaAgendaResponse> {
  const response = await fetch(
    getApiUrl(`/sigefanb/personas/${encodeURIComponent(id)}/invitar`),
    {
      method: "POST",
      credentials: "include",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(input),
    },
  );

  if (!response.ok) {
    throw await HttpError.fromResponse(response);
  }

  return (await response.json()) as InvitarPersonaAgendaResponse;
}

export async function obtenerCedulaPersona(
  personaId: string,
): Promise<{ cedula: string; nacionalidad: string }> {
  const response = await fetch(
    getApiUrl(`/sigefanb/personas/${encodeURIComponent(personaId)}/cedula`),
    {
      method: "GET",
      credentials: "include",
    },
  );

  if (!response.ok) {
    throw await HttpError.fromResponse(response);
  }

  return (await response.json()) as { cedula: string; nacionalidad: string };
}
