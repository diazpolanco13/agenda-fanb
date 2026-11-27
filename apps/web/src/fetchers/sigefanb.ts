import { getApiUrl } from "@/fetchers/get-api-url";
import { HttpError } from "@/lib/http-error";

export type SigefanbPersonalItem = {
  cedula: string;
  cedulaEnmascarada?: string;
  personaToken?: string;
  nacionalidad: "V" | "E";
  nombreCompleto: string;
  nombres?: string | null;
  apellidos?: string | null;
  grado: string;
  categoria?: string | null;
  componente: string | null;
  unidad: string | null;
  cargo?: string | null;
  sexo: string | null;
  insignia: string | null;
  fotoUrl: string;
  origenBd?: string | null;
  agendaUserId?: string | null;
  agendaPersonaId?: string | null;
  tieneCuentaAgenda?: boolean;
  cuentaInactiva?: boolean;
  telefono?: string | null;
  correo?: string | null;
};

export type SigefanbSmartCandidate = SigefanbPersonalItem & {
  score: number;
  motivo: string;
};

export type BuscarPersonalInteligenteInput = {
  q: string;
  grado?: string | null;
  componente?: string | null;
  limit?: number;
};

export type ProvisionarResponsableInput = {
  cedula?: string;
  personaToken?: string;
  workspaceId: string;
};

export type ProvisionarResponsableResponse = {
  user: {
    id: string;
    name: string;
    email: string;
    image: string | null;
    fotoUrl?: string | null;
    cedula: string;
    cedulaEnmascarada?: string;
    nacionalidad?: string | null;
    grado: string | null;
    componente: string | null;
    unidad: string | null;
    pendiente: boolean;
  };
  created: boolean;
};

export async function buscarPersonalSigefanb(
  q: string,
): Promise<SigefanbPersonalItem[]> {
  const response = await fetch(
    getApiUrl(`/sigefanb/personal/buscar?q=${encodeURIComponent(q)}`),
    {
      credentials: "include",
    },
  );

  if (!response.ok) {
    throw await HttpError.fromResponse(response);
  }

  return (await response.json()) as SigefanbPersonalItem[];
}

export async function buscarPersonalInteligenteSigefanb(
  input: BuscarPersonalInteligenteInput,
): Promise<SigefanbSmartCandidate[]> {
  const params = new URLSearchParams({ q: input.q });
  if (input.grado) {
    params.set("grado", input.grado);
  }
  if (input.componente) {
    params.set("componente", input.componente);
  }
  if (input.limit !== undefined) {
    params.set("limit", String(input.limit));
  }

  const response = await fetch(
    getApiUrl(`/sigefanb/personal/inteligente?${params.toString()}`),
    {
      credentials: "include",
    },
  );

  if (!response.ok) {
    throw await HttpError.fromResponse(response);
  }

  return (await response.json()) as SigefanbSmartCandidate[];
}

export async function obtenerPersonalSigefanb(
  cedula: string,
): Promise<SigefanbPersonalItem | null> {
  const response = await fetch(
    getApiUrl(`/sigefanb/personal/${encodeURIComponent(cedula)}`),
    {
      credentials: "include",
    },
  );

  if (response.status === 404) {
    return null;
  }

  if (!response.ok) {
    throw await HttpError.fromResponse(response);
  }

  return (await response.json()) as SigefanbPersonalItem;
}

export async function provisionarResponsableSigefanb(
  input: ProvisionarResponsableInput,
): Promise<ProvisionarResponsableResponse> {
  const response = await fetch(getApiUrl("/sigefanb/provisionar"), {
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

  return (await response.json()) as ProvisionarResponsableResponse;
}
