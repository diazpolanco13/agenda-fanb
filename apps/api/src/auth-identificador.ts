import { and, eq, isNotNull } from "drizzle-orm";
import { Hono } from "hono";
import { auth } from "./auth";
import db from "./database";
import {
  militarPerfilTable,
  personaSigefanbTable,
  userTable,
} from "./database/schema";
import { normalizeCedulaInput } from "./sigefanb/military-assets";

const SAFE_FORWARD_HEADERS = [
  "cookie",
  "origin",
  "referer",
  "user-agent",
  "x-forwarded-for",
  "x-captcha-response",
  "x-turnstile-token",
] as const;

function invalidCredentialsResponse(c: {
  json: (data: unknown, status: 401) => Response;
}) {
  return c.json(
    {
      code: "INVALID_EMAIL_OR_PASSWORD",
      message: "Cédula o contraseña incorrecta",
    },
    401,
  );
}

/**
 * Resuelve la cédula normalizada al correo de la cuenta en el servidor,
 * consultando primero `militar_perfil` y como respaldo `persona_sigefanb`.
 * Nunca reconstruye un correo sintético a partir de la cédula.
 */
export async function resolveLoginEmailByCedula(
  cedula: string,
  database: Pick<typeof db, "select"> = db,
): Promise<string | null> {
  const [perfilRow] = await database
    .select({ email: userTable.email })
    .from(militarPerfilTable)
    .innerJoin(userTable, eq(militarPerfilTable.userId, userTable.id))
    .where(eq(militarPerfilTable.cedula, cedula))
    .limit(1);

  if (perfilRow?.email) {
    return perfilRow.email;
  }

  const [personaRow] = await database
    .select({ email: userTable.email })
    .from(personaSigefanbTable)
    .innerJoin(userTable, eq(personaSigefanbTable.userId, userTable.id))
    .where(
      and(
        eq(personaSigefanbTable.cedula, cedula),
        isNotNull(personaSigefanbTable.userId),
      ),
    )
    .limit(1);

  return personaRow?.email ?? null;
}

/**
 * Router público para iniciar sesión con cédula de identidad o correo electrónico.
 * Resuelve la cédula en el servidor mediante `militar_perfil` / `persona_sigefanb`
 * y reenvía la petición internamente al endpoint `/api/auth/sign-in/email` de Better Auth.
 */
export const authIdentificador = new Hono();

authIdentificador.post("/ingresar", async (c) => {
  const rawBody = (await c.req.json().catch(() => null)) as {
    identificador?: unknown;
    password?: unknown;
  } | null;

  const identificador =
    typeof rawBody?.identificador === "string"
      ? rawBody.identificador.trim()
      : "";
  const password =
    typeof rawBody?.password === "string" ? rawBody.password : "";

  if (!identificador || !password) {
    return invalidCredentialsResponse(c);
  }

  let email: string;
  if (identificador.includes("@")) {
    email = identificador.toLowerCase();
  } else {
    const cedula = normalizeCedulaInput(identificador);
    if (!cedula) {
      return invalidCredentialsResponse(c);
    }

    const resolvedEmail = await resolveLoginEmailByCedula(cedula);
    if (!resolvedEmail) {
      return invalidCredentialsResponse(c);
    }
    email = resolvedEmail;
  }

  const headers = new Headers();
  for (const headerName of SAFE_FORWARD_HEADERS) {
    const value = c.req.raw.headers.get(headerName);
    if (value !== null) {
      headers.set(headerName, value);
    }
  }
  headers.set("content-type", "application/json");

  const targetUrl = new URL("/api/auth/sign-in/email", c.req.raw.url);
  const forwardedRequest = new Request(targetUrl, {
    method: "POST",
    headers,
    body: JSON.stringify({ email, password }),
  });

  return auth.handler(forwardedRequest);
});

export default authIdentificador;
