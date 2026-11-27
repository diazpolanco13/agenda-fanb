import { client } from "@kaneo/libs";
import type { InferResponseType } from "hono/client";
import { HttpError } from "@/lib/http-error";

export type AdminInstitucionPayload = InferResponseType<
  (typeof client)["admin"]["institucion"]["$get"],
  200
>;

export type EscalationLevelConfig =
  AdminInstitucionPayload["escalamiento"]["niveles"][number];
export type AjusteInstitucionalItem =
  AdminInstitucionPayload["ajustes"][number];
export type GradoCatalogoItem = AdminInstitucionPayload["grados"][number];

export type UpdateInstitucionStructuredInput = {
  identidad?: {
    nombreInstitucion?: string;
    nombreApp?: string;
    marcaCorta?: string;
    subtitulo?: string;
    pie?: string;
    logoUrl?: string;
    zonaHoraria?: string;
  };
  membrete?: {
    linea1?: string;
    linea2?: string;
    linea3?: string;
    pie?: string;
  };
  escalamiento?: {
    umbralAmarilloHoras?: number;
    niveles?: EscalationLevelConfig[];
  };
  parteDiario?: {
    activo?: boolean;
    hora?: string;
    zonaHoraria?: string;
  };
  sigefanbSync?: {
    activo?: boolean;
    hora?: string;
    zonaHoraria?: string;
  };
  discurso?: {
    promptSistema?: string;
    ejemplos?: string;
  };
  altaUsuarios?: {
    espacioPorDefectoId?: string | null;
    rolEspacioPorDefecto?: string;
  };
};

export async function getAdminInstitucion(): Promise<AdminInstitucionPayload> {
  const response = await client.admin.institucion.$get();
  if (!response.ok) {
    throw await HttpError.fromResponse(response);
  }
  return response.json();
}

export async function updateAdminInstitucion(
  json: UpdateInstitucionStructuredInput,
): Promise<AdminInstitucionPayload> {
  const response = await client.admin.institucion.$put({ json });
  if (!response.ok) {
    throw await HttpError.fromResponse(response);
  }
  return response.json();
}

export async function uploadAdminInstitucionLogo(
  file: File,
): Promise<{ logoUrl: string }> {
  const formData = new FormData();
  formData.append("file", file);
  const response = await fetch("/api/admin/institucion/logo", {
    method: "POST",
    credentials: "include",
    body: formData,
  });
  if (!response.ok) {
    throw await HttpError.fromResponse(response);
  }
  return response.json() as Promise<{ logoUrl: string }>;
}

export async function deleteAdminInstitucionLogo(): Promise<{
  logoUrl: string;
}> {
  const response = await client.admin.institucion.logo.$delete();
  if (!response.ok) {
    throw await HttpError.fromResponse(response);
  }
  return response.json();
}

export async function createAdminAjuste(json: {
  clave: string;
  tipo: "texto" | "numero" | "booleano" | "json" | "imagen";
  valor: unknown;
  descripcion?: string | null;
  orden?: number;
  activo?: boolean;
}): Promise<AjusteInstitucionalItem> {
  const response = await client.admin.institucion.ajustes.$post({ json });
  if (!response.ok) {
    throw await HttpError.fromResponse(response);
  }
  return response.json();
}

export async function updateAdminAjuste(
  id: string,
  json: {
    tipo?: "texto" | "numero" | "booleano" | "json" | "imagen";
    valor?: unknown;
    descripcion?: string | null;
    orden?: number;
    activo?: boolean;
  },
): Promise<AjusteInstitucionalItem> {
  const response = await client.admin.institucion.ajustes[":id"].$patch({
    param: { id },
    json,
  });
  if (!response.ok) {
    throw await HttpError.fromResponse(response);
  }
  return response.json();
}

export async function deleteAdminAjuste(id: string): Promise<{ id: string }> {
  const response = await client.admin.institucion.ajustes[":id"].$delete({
    param: { id },
  });
  if (!response.ok) {
    throw await HttpError.fromResponse(response);
  }
  return response.json();
}

export async function createAdminGrado(json: {
  nombre: string;
  abreviatura: string;
  categoria?: string | null;
  familia?: string | null;
  orden?: number;
  activo?: boolean;
}): Promise<GradoCatalogoItem> {
  const response = await client.admin.institucion.grados.$post({ json });
  if (!response.ok) {
    throw await HttpError.fromResponse(response);
  }
  return response.json();
}

export async function updateAdminGrado(
  id: string,
  json: {
    nombre?: string;
    abreviatura?: string;
    categoria?: string | null;
    familia?: string | null;
    orden?: number;
    activo?: boolean;
  },
): Promise<GradoCatalogoItem> {
  const response = await client.admin.institucion.grados[":id"].$patch({
    param: { id },
    json,
  });
  if (!response.ok) {
    throw await HttpError.fromResponse(response);
  }
  return response.json();
}

export async function deleteAdminGrado(id: string): Promise<{ id: string }> {
  const response = await client.admin.institucion.grados[":id"].$delete({
    param: { id },
  });
  if (!response.ok) {
    throw await HttpError.fromResponse(response);
  }
  return response.json();
}
