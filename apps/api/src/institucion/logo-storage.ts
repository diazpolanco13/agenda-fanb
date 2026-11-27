import {
  DeleteObjectCommand,
  PutObjectCommand,
  S3Client,
  type S3ClientConfig,
} from "@aws-sdk/client-s3";
import { createId } from "@paralleldrive/cuid2";
import { HTTPException } from "hono/http-exception";
import {
  applyKeyPrefix,
  getFileExtension,
  getPrivateObject,
  parseBoolean,
  resolveS3Credentials,
} from "../storage/s3";
import { resolveFileSecret } from "../utils/file-secret";

export const MAX_LOGO_UPLOAD_BYTES = 5 * 1024 * 1024;

const ALLOWED_LOGO_MIME_TYPES = new Map<string, string>([
  ["image/png", "png"],
  ["image/jpeg", "jpg"],
  ["image/jpg", "jpg"],
  ["image/webp", "webp"],
]);

function getLogoS3Config() {
  const endpoint = process.env.S3_ENDPOINT?.trim() || "";
  const bucket = process.env.S3_BUCKET?.trim() || "";
  if (!endpoint || !bucket) {
    throw new HTTPException(503, {
      message: "El almacenamiento S3 no está configurado en el servidor.",
    });
  }

  let accessKeyId = "";
  let secretAccessKey = "";
  try {
    accessKeyId = resolveFileSecret("S3_ACCESS_KEY_ID")?.trim() || "";
    secretAccessKey = resolveFileSecret("S3_SECRET_ACCESS_KEY")?.trim() || "";
  } catch {
    throw new HTTPException(503, {
      message: "Las credenciales de almacenamiento S3 no están disponibles.",
    });
  }

  let credentials: { accessKeyId: string; secretAccessKey: string } | undefined;
  try {
    credentials = resolveS3Credentials(accessKeyId, secretAccessKey);
  } catch {
    throw new HTTPException(503, {
      message: "Configuración de credenciales S3 incompleta.",
    });
  }

  return {
    endpoint,
    region: process.env.S3_REGION?.trim() || "us-east-1",
    bucket,
    credentials,
    forcePathStyle: parseBoolean(process.env.S3_FORCE_PATH_STYLE, true),
    keyPrefix: process.env.S3_KEY_PREFIX?.trim() || "",
  };
}

function buildS3Client(cfg: ReturnType<typeof getLogoS3Config>): S3Client {
  const clientConfig: S3ClientConfig = {
    endpoint: cfg.endpoint,
    region: cfg.region,
    forcePathStyle: cfg.forcePathStyle,
    requestChecksumCalculation: "WHEN_REQUIRED",
    ...(cfg.credentials ? { credentials: cfg.credentials } : {}),
  };
  return new S3Client(clientConfig);
}

export async function uploadLogoToS3(file: File): Promise<{
  objectKey: string;
  publicUrl: string;
  mimeType: string;
  size: number;
}> {
  if (!Number.isFinite(file.size) || file.size <= 0) {
    throw new HTTPException(400, {
      message: "El archivo de logo está vacío.",
    });
  }
  if (file.size > MAX_LOGO_UPLOAD_BYTES) {
    throw new HTTPException(400, {
      message: "El logo supera el tamaño máximo permitido de 5 MB.",
    });
  }

  const declaredMime =
    (file.type || "").toLowerCase().split(";")[0]?.trim() || "";
  let ext = ALLOWED_LOGO_MIME_TYPES.get(declaredMime);
  let mimeType = declaredMime;
  if (!ext) {
    const fileExt = getFileExtension(file.name);
    if (fileExt === "png") {
      ext = "png";
      mimeType = "image/png";
    } else if (fileExt === "jpg" || fileExt === "jpeg") {
      ext = "jpg";
      mimeType = "image/jpeg";
    } else if (fileExt === "webp") {
      ext = "webp";
      mimeType = "image/webp";
    }
  }

  if (!ext || !mimeType) {
    throw new HTTPException(400, {
      message: "Formato de imagen inválido. Usa PNG, JPG o WebP.",
    });
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  if (buffer.byteLength === 0 || buffer.byteLength > MAX_LOGO_UPLOAD_BYTES) {
    throw new HTTPException(400, {
      message: "El tamaño del archivo de logo es inválido.",
    });
  }

  const cfg = getLogoS3Config();
  const versionId = createId();
  const objectKey = applyKeyPrefix(
    cfg.keyPrefix,
    `institucion/logo-${versionId}.${ext}`,
  );

  const client = buildS3Client(cfg);
  try {
    await client.send(
      new PutObjectCommand({
        Bucket: cfg.bucket,
        Key: objectKey,
        Body: buffer,
        ContentType: mimeType,
        ContentLength: buffer.byteLength,
      }),
    );
  } catch (error) {
    console.error("Error subiendo logo institucional a S3:", error);
    throw new HTTPException(503, {
      message: "No se pudo guardar el logo en el almacenamiento S3.",
    });
  }

  return {
    objectKey,
    publicUrl: `/api/institucion/logo?v=${versionId}`,
    mimeType,
    size: buffer.byteLength,
  };
}

export async function removeLogoFromS3(objectKey: string): Promise<void> {
  if (!objectKey.trim()) return;
  try {
    const cfg = getLogoS3Config();
    const client = buildS3Client(cfg);
    await client.send(
      new DeleteObjectCommand({
        Bucket: cfg.bucket,
        Key: objectKey,
      }),
    );
  } catch (error) {
    console.warn("No se pudo eliminar el logo anterior en S3:", error);
  }
}

export async function streamLogoFromS3(objectKey: string): Promise<{
  bytes: Uint8Array;
  contentType: string;
  etag?: string;
} | null> {
  if (!objectKey.trim()) return null;
  try {
    const obj = await getPrivateObject(objectKey);
    const stream = obj.body as ReadableStream<Uint8Array>;
    const reader = stream.getReader();
    const chunks: Uint8Array[] = [];
    let total = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        chunks.push(value);
        total += value.byteLength;
      }
    }
    const merged = new Uint8Array(total);
    let offset = 0;
    for (const chunk of chunks) {
      merged.set(chunk, offset);
      offset += chunk.byteLength;
    }
    return {
      bytes: merged,
      contentType: obj.contentType || "image/png",
      etag: obj.etag,
    };
  } catch (error) {
    console.warn("No se pudo leer el logo institucional desde S3:", error);
    return null;
  }
}
