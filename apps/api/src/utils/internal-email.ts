import { createId } from "@paralleldrive/cuid2";
import { maskCedula } from "../sigefanb/military-assets";

export const DEFAULT_INTERNAL_EMAIL_DOMAIN = "agenda.mppd.local";

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Resuelve el dominio interno configurado para correos sintéticos de cuentas sin email real.
 */
export function getInternalEmailDomain(
  env: NodeJS.ProcessEnv = process.env,
): string {
  const raw = env.AGENDA_INTERNAL_EMAIL_DOMAIN?.trim()
    .toLowerCase()
    .replace(/^@+/, "");
  if (!raw || /[\s@]/.test(raw) || !raw.includes(".")) {
    return DEFAULT_INTERNAL_EMAIL_DOMAIN;
  }
  return raw;
}

/**
 * Lista única de dominios internos válidos (el configurado y el histórico por compatibilidad).
 */
export function getInternalEmailDomains(
  env: NodeJS.ProcessEnv = process.env,
): string[] {
  const configured = getInternalEmailDomain(env);
  return configured === DEFAULT_INTERNAL_EMAIL_DOMAIN
    ? [configured]
    : [configured, DEFAULT_INTERNAL_EMAIL_DOMAIN];
}

/**
 * Indica si un correo pertenece al dominio interno sintético configurado o histórico.
 */
export function isInternalEmail(
  email: string | null | undefined,
  env: NodeJS.ProcessEnv = process.env,
): boolean {
  const normalized = email?.trim().toLowerCase();
  if (!normalized) return false;
  return getInternalEmailDomains(env).some((domain) =>
    normalized.endsWith(`@${domain}`),
  );
}

/**
 * Genera un correo interno opaco (`u-<cuid>@<dominio>`) que no expone la cédula.
 */
export function generateOpaqueInternalEmail(
  domain: string = getInternalEmailDomain(),
): string {
  return `u-${createId()}@${domain}`;
}

const LEGACY_CEDULA_LOCAL_PATTERN = /^[ve]?\d{5,10}(?:\.[a-f0-9]{4,12})?$/i;

/**
 * Detecta correos internos legados construidos a partir de la cédula (`v12345678@agenda.mppd.local`).
 */
export function isLegacyCedulaInternalEmail(
  email: string | null | undefined,
  env: NodeJS.ProcessEnv = process.env,
): boolean {
  const normalized = email?.trim().toLowerCase();
  if (!normalized) return false;
  const atIndex = normalized.lastIndexOf("@");
  if (atIndex <= 0) return false;
  const local = normalized.slice(0, atIndex);
  const domain = normalized.slice(atIndex + 1);
  if (!getInternalEmailDomains(env).includes(domain)) {
    return false;
  }
  return LEGACY_CEDULA_LOCAL_PATTERN.test(local);
}

/**
 * Reemplaza en un texto libre cualquier correo interno legado que contenga cédula por su forma enmascarada.
 */
export function maskLegacyCedulaEmailsInString(
  value: string,
  env: NodeJS.ProcessEnv = process.env,
  extraDomains: readonly string[] = [],
): string {
  if (!value) return value;
  const domains = [
    ...new Set([
      ...getInternalEmailDomains(env),
      ...extraDomains.map((d) => d.trim().toLowerCase()).filter(Boolean),
    ]),
  ];
  const domainPattern = domains.map(escapeRegExp).join("|");
  const pattern = new RegExp(
    `(?<![A-Za-z0-9._-])([ve]?)(\\d{5,10})(?:\\.[a-f0-9]{4,12})?@(?:${domainPattern})(?![A-Za-z0-9.-])`,
    "gi",
  );
  return value.replace(pattern, (_match, prefix: string, digits: string) => {
    const nac = prefix ? prefix.toUpperCase() : "V";
    return `${nac}-••••${digits.slice(-4)}`;
  });
}

/**
 * Enmascara correos sintéticos institucionales en bitácora y preserva correos opacos o reales.
 */
export function maskInternalEmailForAudit(
  email: string | null | undefined,
  cedula?: string | null,
  nacionalidad?: string | null,
  env: NodeJS.ProcessEnv = process.env,
): string | null {
  const trimmed = email?.trim();
  if (!trimmed) return null;

  if (isInternalEmail(trimmed, env)) {
    if (isLegacyCedulaInternalEmail(trimmed, env)) {
      if (cedula) {
        return maskCedula(cedula, nacionalidad);
      }
      return maskLegacyCedulaEmailsInString(trimmed, env);
    }
    if (cedula) {
      return maskCedula(cedula, nacionalidad);
    }
    return trimmed;
  }

  return trimmed;
}
