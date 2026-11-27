import { abbreviateMilitaryRank } from "@/components/executive/rank-format";
import { normalizeSigefanbRankCode } from "@/lib/grado-cargo";
import { rankInsignia } from "@/lib/military-assets";
import {
  type GradoCatalogoEntry,
  useInstitucionStore,
} from "@/store/institucion";

export type FormatPersonaNombreInput = {
  grado?: string | null;
  apellidos?: string | null;
  nombres?: string | null;
  nombreCompleto?: string | null;
  name?: string | null;
  cedula?: string | null;
  tieneCedula?: boolean;
  grados?: ReadonlyArray<GradoCatalogoEntry>;
  sinGrado?: boolean;
  fallback?: string;
};

export type FormattedPersonaNombre = {
  display: string;
  apellidosNombre: string;
  gradoAbrev: string | null;
  prefix: string;
  suffix: string;
  fullTitle: string;
};

function normalizeLookupKey(value: string): string {
  return value
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/\.+$/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function stripLeadingRankIfRepeated(text: string, gradoAbrev: string): string {
  const cleanAbrev = gradoAbrev.replace(/\.+$/g, "").trim();
  if (!cleanAbrev) return text;
  const pattern = new RegExp(`^${escapeRegExp(cleanAbrev)}\\.?\\s+`, "i");
  return text.replace(pattern, "").trim();
}

/**
 * Abrevia un grado militar usando el catálogo institucional (`grado_catalogo`)
 * cargado desde la API en `useInstitucionStore`, con respaldo al mapa existente
 * de `rank-format.ts` cuando el catálogo aún no está hidratado.
 */
export function abbreviateGrado(
  grado: string | null | undefined,
  gradosCatalogo?: ReadonlyArray<GradoCatalogoEntry>,
): string | null {
  const raw = grado?.trim();
  if (!raw) return null;

  const catalog = gradosCatalogo ?? useInstitucionStore.getState().grados ?? [];
  const candidateKeys = [
    normalizeLookupKey(raw),
    normalizeLookupKey(normalizeSigefanbRankCode(raw)),
  ].filter(Boolean);

  for (const key of candidateKeys) {
    for (const item of catalog) {
      if (
        normalizeLookupKey(item.nombreNormalizado || item.nombre) === key ||
        normalizeLookupKey(item.nombre) === key ||
        normalizeLookupKey(item.abreviatura) === key
      ) {
        return item.abreviatura;
      }
    }
  }

  const insigniaName = rankInsignia(raw)?.name;
  if (insigniaName) {
    const insigniaKey = normalizeLookupKey(insigniaName);
    for (const item of catalog) {
      if (
        normalizeLookupKey(item.nombreNormalizado || item.nombre) ===
          insigniaKey ||
        normalizeLookupKey(item.nombre) === insigniaKey
      ) {
        return item.abreviatura;
      }
    }
    return abbreviateMilitaryRank(insigniaName);
  }

  return abbreviateMilitaryRank(raw);
}

/**
 * Formatea nombres militares/SIGEFANB como `"GradoAbrev Apellidos, Nombres"`.
 *
 * Criterio de separación:
 * - Si existen `apellidos` y `nombres` separados (provenientes de SIGEFANB), los usa directamente.
 * - Si solo viene `nombreCompleto` y ya trae exactamente un separador coma (`"Apellidos, Nombres"`),
 *   conserva esa separación sin aplicar heurísticas frágiles por cantidad de palabras.
 * - Si el usuario no tiene cédula vinculada (`tieneCedula === false`, o sin cédula/grado/apellidos/nombres),
 *   devuelve su nombre normal sin reordenarlo.
 */
export function formatPersonaNombre({
  grado,
  apellidos,
  nombres,
  nombreCompleto,
  name,
  cedula,
  tieneCedula,
  grados,
  sinGrado = false,
  fallback = "",
}: FormatPersonaNombreInput): FormattedPersonaNombre {
  const cleanFull = (nombreCompleto ?? name ?? "").trim();
  const cleanApellidos = apellidos?.trim() || "";
  const cleanNombres = nombres?.trim() || "";
  const cleanGrado = grado?.trim() || "";
  const cleanCedula = cedula?.trim() || "";

  const isPlainAccount =
    tieneCedula === false ||
    (tieneCedula === undefined &&
      !cleanCedula &&
      !cleanGrado &&
      !cleanApellidos &&
      !cleanNombres);

  if (isPlainAccount) {
    const plain = cleanFull || fallback;
    return {
      display: plain,
      apellidosNombre: plain,
      gradoAbrev: null,
      prefix: plain,
      suffix: "",
      fullTitle: plain,
    };
  }

  const gradoAbrev =
    !sinGrado && cleanGrado ? abbreviateGrado(cleanGrado, grados) : null;

  let apellidosPart = "";
  let nombresPart = "";
  let apellidosNombre = "";

  if (cleanApellidos && cleanNombres) {
    apellidosPart = cleanApellidos;
    nombresPart = cleanNombres;
    apellidosNombre = `${cleanApellidos}, ${cleanNombres}`;
  } else if (cleanFull) {
    const firstComma = cleanFull.indexOf(",");
    const lastComma = cleanFull.lastIndexOf(",");
    if (
      firstComma > 0 &&
      firstComma === lastComma &&
      cleanFull.slice(firstComma + 1).trim().length > 0
    ) {
      apellidosPart = cleanFull.slice(0, firstComma).trim();
      nombresPart = cleanFull.slice(firstComma + 1).trim();
      apellidosNombre = `${apellidosPart}, ${nombresPart}`;
    } else {
      apellidosPart = cleanFull;
      apellidosNombre = cleanFull;
    }
  } else if (cleanApellidos || cleanNombres) {
    apellidosPart = cleanApellidos || cleanNombres;
    apellidosNombre = apellidosPart;
  } else {
    apellidosPart = fallback;
    apellidosNombre = fallback;
  }

  if (gradoAbrev && apellidosPart) {
    apellidosPart = stripLeadingRankIfRepeated(apellidosPart, gradoAbrev);
    apellidosNombre = nombresPart
      ? `${apellidosPart}, ${nombresPart}`
      : apellidosPart;
  }

  const prefix = [gradoAbrev, apellidosPart].filter(Boolean).join(" ").trim();
  const suffix = nombresPart ? `, ${nombresPart}` : "";
  const display = `${prefix}${suffix}`.trim() || fallback;

  return {
    display,
    apellidosNombre: apellidosNombre || display,
    gradoAbrev,
    prefix: prefix || display,
    suffix,
    fullTitle: display,
  };
}
