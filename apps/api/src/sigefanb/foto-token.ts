import {
  createCipheriv,
  createDecipheriv,
  createHmac,
  timingSafeEqual,
} from "node:crypto";
import { HTTPException } from "hono/http-exception";
import { resolveAuthSecret } from "../utils/auth-secret";
import { maskInternalEmailForAudit } from "../utils/internal-email";
import { maskCedula, normalizeCedulaInput } from "./military-assets";

const TOKEN_VERSION = 1;
const IV_LENGTH = 16;
const MAC_LENGTH = 32;
const DEFAULT_TTL_SECONDS = 24 * 60 * 60;
const CACHE_BUCKET_SECONDS = 60 * 60;

function deriveKeys(secret = resolveAuthSecret()) {
  const encKey = createHmac("sha256", secret)
    .update("agenda:sigefanb-foto:enc:v1")
    .digest();
  const macKey = createHmac("sha256", secret)
    .update("agenda:sigefanb-foto:mac:v1")
    .digest();
  return { encKey, macKey };
}

function computeExp(ttlSeconds: number, nowMs: number): number {
  const nowSec = Math.floor(nowMs / 1000);
  if (ttlSeconds >= CACHE_BUCKET_SECONDS) {
    return (
      Math.ceil((nowSec + ttlSeconds) / CACHE_BUCKET_SECONDS) *
      CACHE_BUCKET_SECONDS
    );
  }
  return nowSec + ttlSeconds;
}

/**
 * Emite un token opaco cifrado (AES-256-CTR) y autenticado (HMAC-SHA256)
 * con caducidad para evitar exponer la cédula en URLs o payloads.
 */
export function signFotoToken(
  cedula: string,
  options?: {
    ttlSeconds?: number;
    nowMs?: number;
    secret?: string;
  },
): string {
  const normalizedCedula = normalizeCedulaInput(cedula);
  if (!normalizedCedula) {
    throw new Error("Cédula inválida para firmar token de fotografía");
  }

  const ttlSeconds = options?.ttlSeconds ?? DEFAULT_TTL_SECONDS;
  const nowMs = options?.nowMs ?? Date.now();
  const exp = computeExp(ttlSeconds, nowMs);
  const payload = Buffer.from(`${normalizedCedula}|${exp}`, "utf8");

  const { encKey, macKey } = deriveKeys(options?.secret);
  const iv = createHmac("sha256", macKey)
    .update("iv:v1:")
    .update(payload)
    .digest()
    .subarray(0, IV_LENGTH);

  const cipher = createCipheriv("aes-256-ctr", encKey, iv);
  const ciphertext = Buffer.concat([cipher.update(payload), cipher.final()]);

  const mac = createHmac("sha256", macKey)
    .update("mac:v1:")
    .update(iv)
    .update(ciphertext)
    .digest();

  return Buffer.concat([
    Buffer.from([TOKEN_VERSION]),
    iv,
    ciphertext,
    mac,
  ]).toString("base64url");
}

/**
 * Verifica un token opaco de fotografía y devuelve `{ cedula, exp }` si es válido y vigente.
 */
export function verifyFotoToken(
  token: string,
  options?: {
    nowMs?: number;
    secret?: string;
  },
): { cedula: string; exp: number } | null {
  const trimmed = token.trim();
  if (!trimmed || !/^[A-Za-z0-9_-]+$/.test(trimmed)) {
    return null;
  }

  let raw: Buffer;
  try {
    raw = Buffer.from(trimmed, "base64url");
  } catch {
    return null;
  }

  const minLen = 1 + IV_LENGTH + 1 + MAC_LENGTH;
  if (raw.length < minLen || raw[0] !== TOKEN_VERSION) {
    return null;
  }

  const iv = raw.subarray(1, 1 + IV_LENGTH);
  const ciphertext = raw.subarray(1 + IV_LENGTH, raw.length - MAC_LENGTH);
  const providedMac = raw.subarray(raw.length - MAC_LENGTH);

  let keys: ReturnType<typeof deriveKeys>;
  try {
    keys = deriveKeys(options?.secret);
  } catch {
    return null;
  }

  const expectedMac = createHmac("sha256", keys.macKey)
    .update("mac:v1:")
    .update(iv)
    .update(ciphertext)
    .digest();

  if (
    providedMac.length !== expectedMac.length ||
    !timingSafeEqual(providedMac, expectedMac)
  ) {
    return null;
  }

  const decipher = createDecipheriv("aes-256-ctr", keys.encKey, iv);
  const plaintext = Buffer.concat([
    decipher.update(ciphertext),
    decipher.final(),
  ]).toString("utf8");

  const separatorIdx = plaintext.indexOf("|");
  if (separatorIdx <= 0) return null;

  const rawCedula = plaintext.slice(0, separatorIdx);
  const rawExp = plaintext.slice(separatorIdx + 1);
  if (!/^\d+$/.test(rawExp)) return null;

  const exp = Number.parseInt(rawExp, 10);
  const nowSec = Math.floor((options?.nowMs ?? Date.now()) / 1000);
  if (!Number.isSafeInteger(exp) || exp < nowSec) {
    return null;
  }

  const normalizedCedula = normalizeCedulaInput(rawCedula);
  if (!normalizedCedula) return null;

  return { cedula: normalizedCedula, exp };
}

export function buildPersonaFotoUrl(personaId: string): string {
  return `/api/sigefanb/foto/p/${encodeURIComponent(personaId)}`;
}

export function buildUserFotoUrl(userId: string): string {
  return `/api/sigefanb/foto/u/${encodeURIComponent(userId)}`;
}

export function buildTokenFotoUrl(cedula: string): string {
  return `/api/sigefanb/foto/t/${signFotoToken(cedula)}`;
}

/**
 * Construye la URL opaca de fotografía priorizando el identificador interno del usuario,
 * luego `persona_sigefanb.id` y finalmente el token firmado temporal si no hay registro local.
 */
export function buildOpaqueFotoUrl(opts: {
  userId?: string | null;
  personaId?: string | null;
  cedula?: string | null;
  fallbackImage?: string | null;
}): string | null {
  const cleanUserId = opts.userId?.trim() || null;
  const cleanPersonaId = opts.personaId?.trim() || null;
  const normalizedCedula = opts.cedula
    ? normalizeCedulaInput(opts.cedula)
    : null;

  if (normalizedCedula && cleanUserId) {
    return buildUserFotoUrl(cleanUserId);
  }
  if (cleanPersonaId) {
    return buildPersonaFotoUrl(cleanPersonaId);
  }
  if (normalizedCedula) {
    return buildTokenFotoUrl(normalizedCedula);
  }
  return opts.fallbackImage ?? null;
}

export function buildOpaqueFotoEtag(
  cedula: string,
  contentLength: number,
  secret?: string,
): string {
  const { macKey } = deriveKeys(secret);
  const digest = createHmac("sha256", macKey)
    .update(`etag:${cedula}:${contentLength}`)
    .digest("hex")
    .slice(0, 24);
  return `"sigefanb-${digest}"`;
}

export function resolveCedulaOrToken(input: {
  cedula?: string | null;
  personaToken?: string | null;
}): string {
  const token = input.personaToken?.trim();
  if (token) {
    const verified = verifyFotoToken(token);
    if (!verified) {
      throw new HTTPException(400, {
        message: "Token de persona inválido o expirado",
      });
    }
    return verified.cedula;
  }

  const normalized = input.cedula ? normalizeCedulaInput(input.cedula) : null;
  if (!normalized) {
    throw new HTTPException(400, { message: "Cédula inválida" });
  }
  return normalized;
}

/**
 * Enmascara cédulas dentro de términos de búsqueda antes de persistirlos en auditoría.
 */
export function maskQueryForAudit(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return "";
  const direct = normalizeCedulaInput(trimmed);
  if (direct) {
    const prefix = /^[Ee]/.test(trimmed) ? "E" : "V";
    return maskCedula(direct, prefix);
  }
  return trimmed.replace(
    /\b(\d{6,10})\b/g,
    (digits) => `••••${digits.slice(-4)}`,
  );
}

/**
 * Enmascara correos sintéticos institucionales en auditoría.
 */
export function maskEmailForAudit(
  email: string | null | undefined,
  cedula?: string | null,
  nacionalidad?: string | null,
): string | null {
  return maskInternalEmailForAudit(email, cedula, nacionalidad);
}
