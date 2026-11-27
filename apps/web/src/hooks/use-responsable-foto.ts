import { useCallback, useEffect, useMemo, useState } from "react";
import { getAssigneeColor } from "@/lib/agenda-palette";
import { getInitials } from "@/lib/get-initials";

const FAILED_FOTO_TTL_MS = 60_000;
const failedFotoUrls = new Map<string, number>();
const failedFotoListeners = new Set<() => void>();

function isFailedUrl(
  url: string | null | undefined,
  now = Date.now(),
): boolean {
  if (!url) return false;
  const expiresAt = failedFotoUrls.get(url);
  if (expiresAt === undefined) return false;
  if (expiresAt <= now) {
    failedFotoUrls.delete(url);
    return false;
  }
  return true;
}

function recordFailedUrl(url: string): boolean {
  const now = Date.now();
  const prevExpiry = failedFotoUrls.get(url);
  failedFotoUrls.set(url, now + FAILED_FOTO_TTL_MS);
  if (prevExpiry !== undefined && prevExpiry > now) {
    return false;
  }
  for (const listener of failedFotoListeners) {
    listener();
  }
  return true;
}

export function clearFailedFotoUrlsCache() {
  failedFotoUrls.clear();
  for (const listener of failedFotoListeners) {
    listener();
  }
}

const RANK_PREFIXES = new Set([
  "G/J",
  "M/G",
  "G/D",
  "G/B",
  "ALM.",
  "ALM",
  "V/A",
  "C/A",
  "C/N",
  "CNEL.",
  "CNEL",
  "TCNEL.",
  "TCNEL",
  "MAY.",
  "MAY",
  "CAP.",
  "CAP",
  "PTTE.",
  "PTTE",
  "TTE.",
  "TTE",
  "S/S",
  "S/A",
  "S/M1",
  "S/M2",
  "S/M3",
  "S/1",
  "S/2",
]);

/**
 * Extrae iniciales legibles omitiendo abreviaturas de grado militar venezolano
 * cuando existen nombres propios después del grado.
 */
export function getResponsableInitials(
  name: string | null | undefined,
  fallback = "??",
): string {
  const parts = name?.trim().split(/\s+/).filter(Boolean) ?? [];
  if (parts.length === 0) return getInitials(null, fallback);

  const withoutRank =
    parts.length > 1 && RANK_PREFIXES.has(parts[0].toUpperCase())
      ? parts.slice(1)
      : parts;

  return getInitials(withoutRank.join(" "), fallback);
}

export type MilitaryProfileMeta = {
  cedula?: string | null;
  fotoUrl?: string | null;
  nacionalidad?: string | null;
  nombres?: string | null;
  apellidos?: string | null;
  grado?: string | null;
  categoria?: string | null;
  componente?: string | null;
  unidad?: string | null;
  cargo?: string | null;
  telefono?: string | null;
  correo?: string | null;
};

export function indexMilitaryProfiles(
  members: ReadonlyArray<{ id: string } & MilitaryProfileMeta> | undefined,
): Map<string, MilitaryProfileMeta> {
  const map = new Map<string, MilitaryProfileMeta>();
  for (const member of members ?? []) {
    if (
      member.cedula ||
      member.fotoUrl ||
      member.nombres ||
      member.apellidos ||
      member.grado ||
      member.categoria ||
      member.componente ||
      member.unidad ||
      member.cargo ||
      member.telefono ||
      member.correo
    ) {
      map.set(member.id, {
        cedula: member.cedula ?? null,
        fotoUrl: member.fotoUrl ?? null,
        nacionalidad: member.nacionalidad ?? null,
        nombres: member.nombres ?? null,
        apellidos: member.apellidos ?? null,
        grado: member.grado ?? null,
        categoria: member.categoria ?? null,
        componente: member.componente ?? null,
        unidad: member.unidad ?? null,
        cargo: member.cargo ?? null,
        telefono: member.telefono ?? null,
        correo: member.correo ?? null,
      });
    }
  }
  return map;
}

export function resolvePersonMilitary(
  userId: string | null | undefined,
  byUserId: ReadonlyMap<string, MilitaryProfileMeta>,
  tasks?: ReadonlyArray<{
    assigneeCedula?: string | null;
    assigneeFotoUrl?: string | null;
    assigneeNacionalidad?: string | null;
    assigneeNombres?: string | null;
    assigneeApellidos?: string | null;
    assigneeGrado?: string | null;
    assigneeCategoria?: string | null;
    assigneeComponente?: string | null;
    assigneeUnidad?: string | null;
    assigneeCargo?: string | null;
    assigneeTelefono?: string | null;
    assigneeCorreo?: string | null;
  }>,
): MilitaryProfileMeta {
  const fromMember = userId ? byUserId.get(userId) : undefined;
  const fromTask = tasks?.find(
    (task) =>
      task.assigneeCedula ||
      task.assigneeFotoUrl ||
      task.assigneeNombres ||
      task.assigneeApellidos ||
      task.assigneeGrado ||
      task.assigneeCategoria ||
      task.assigneeComponente ||
      task.assigneeUnidad ||
      task.assigneeCargo,
  );
  return {
    cedula: fromMember?.cedula ?? fromTask?.assigneeCedula ?? null,
    fotoUrl: fromMember?.fotoUrl ?? fromTask?.assigneeFotoUrl ?? null,
    nacionalidad:
      fromMember?.nacionalidad ?? fromTask?.assigneeNacionalidad ?? null,
    nombres: fromMember?.nombres ?? fromTask?.assigneeNombres ?? null,
    apellidos: fromMember?.apellidos ?? fromTask?.assigneeApellidos ?? null,
    grado: fromMember?.grado ?? fromTask?.assigneeGrado ?? null,
    categoria: fromMember?.categoria ?? fromTask?.assigneeCategoria ?? null,
    componente: fromMember?.componente ?? fromTask?.assigneeComponente ?? null,
    unidad: fromMember?.unidad ?? fromTask?.assigneeUnidad ?? null,
    cargo: fromMember?.cargo ?? fromTask?.assigneeCargo ?? null,
    telefono: fromMember?.telefono ?? fromTask?.assigneeTelefono ?? null,
    correo: fromMember?.correo ?? fromTask?.assigneeCorreo ?? null,
  };
}

export type UseResponsableFotoOptions = {
  userId?: string | null;
  personaId?: string | null;
  cedula?: string | null;
  fotoUrl?: string | null;
  image?: string | null;
  name?: string | null;
};

function isLegacyRawCedulaFotoUrl(url: string | null | undefined): boolean {
  return Boolean(url && /^\/api\/sigefanb\/foto\/\d+(?:[?#]|$)/.test(url));
}

function isExpiringTokenFotoUrl(url: string | null | undefined): boolean {
  return Boolean(url && url.startsWith("/api/sigefanb/foto/t/"));
}

/**
 * Punto único de resolución de foto e iniciales de responsables.
 * Usa exclusivamente rutas opacas SIGEFANB (`/api/sigefanb/foto/p|u|t/...`)
 * sin exponer la cédula en el DOM ni en URLs; prioriza rutas no caducables
 * (`/u/` o `/p/`), renueva/reintenta si un token caduca y cae a `image` local
 * o a iniciales institucionales.
 */
export function useResponsableFoto({
  userId,
  personaId,
  cedula,
  fotoUrl,
  image,
  name,
}: UseResponsableFotoOptions) {
  const [errorVersion, setErrorVersion] = useState(0);

  useEffect(() => {
    const onFailed = () => setErrorVersion((version) => version + 1);
    failedFotoListeners.add(onFailed);
    return () => {
      failedFotoListeners.delete(onFailed);
    };
  }, []);

  const cleanCedula = cedula?.trim() || null;
  const cleanUserId = userId?.trim() || null;
  const cleanPersonaId = personaId?.trim() || null;
  const cleanImage = image?.trim() || null;
  const rawFotoUrl = fotoUrl?.trim() || null;
  const cleanFotoUrl =
    rawFotoUrl && !isLegacyRawCedulaFotoUrl(rawFotoUrl) ? rawFotoUrl : null;

  const stablePersonaUrl = cleanPersonaId
    ? `/api/sigefanb/foto/p/${encodeURIComponent(cleanPersonaId)}`
    : null;
  const stableUserUrl =
    cleanUserId && (cleanCedula || cleanFotoUrl || stablePersonaUrl)
      ? `/api/sigefanb/foto/u/${encodeURIComponent(cleanUserId)}`
      : null;

  const markFailed = useCallback((url: string | null | undefined) => {
    if (!url) return;
    if (!recordFailedUrl(url)) {
      setErrorVersion((version) => version + 1);
    }
  }, []);

  return useMemo(() => {
    void errorVersion;
    const candidates: string[] = [];
    const pushCandidate = (candidate: string | null | undefined) => {
      if (!candidate) return;
      if (isLegacyRawCedulaFotoUrl(candidate)) return;
      if (!candidates.includes(candidate)) candidates.push(candidate);
    };

    if (cleanFotoUrl && !isExpiringTokenFotoUrl(cleanFotoUrl)) {
      pushCandidate(cleanFotoUrl);
    }
    if (cleanUserId && cleanCedula) {
      pushCandidate(stableUserUrl);
    }
    if (cleanPersonaId) {
      pushCandidate(stablePersonaUrl);
    }
    pushCandidate(cleanFotoUrl);
    pushCandidate(cleanImage);

    const available = candidates.filter((candidate) => !isFailedUrl(candidate));
    const src = available[0] ?? null;
    const fallbackSrc = available[1] ?? null;

    const initials = getResponsableInitials(name, "?");
    const swatch = getAssigneeColor(
      cleanUserId || cleanPersonaId || cleanCedula || name || "unassigned",
    );

    return {
      src,
      fallbackSrc,
      initials,
      swatch,
      markFailed,
    };
  }, [
    cleanUserId,
    cleanPersonaId,
    cleanCedula,
    cleanFotoUrl,
    cleanImage,
    stableUserUrl,
    stablePersonaUrl,
    name,
    errorVersion,
    markFailed,
  ]);
}
