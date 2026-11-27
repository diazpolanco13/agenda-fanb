import { HTTPException } from "hono/http-exception";
import { apiRouter, createRoute, errorResponse } from "../openapi";
import { getInstitutionLogoBytes } from "./service";

const getPublicLogoRoute = createRoute({
  method: "get",
  operationId: "getPublicInstitucionLogo",
  path: "/logo",
  tags: ["Config"],
  summary: "Descargar logo institucional configurado",
  security: [],
  responses: {
    200: {
      description: "Imagen del logo institucional",
      content: {
        "image/*": { schema: { type: "string", format: "binary" } },
      },
    },
    404: errorResponse("Logo no configurado"),
  },
});

const publicInstitucionLogoRouter = apiRouter().openapi(
  getPublicLogoRoute,
  async () => {
    const logo = await getInstitutionLogoBytes();
    if (!logo) {
      throw new HTTPException(404, {
        message: "No hay un logo institucional almacenado.",
      });
    }

    return new Response(new Uint8Array(logo.bytes) as BodyInit, {
      headers: {
        "Cache-Control": "public, max-age=300",
        "Content-Length": logo.bytes.byteLength.toString(),
        "Content-Type": logo.contentType,
        "X-Content-Type-Options": "nosniff",
        ...(logo.etag ? { ETag: logo.etag } : {}),
      },
    });
  },
);

export default publicInstitucionLogoRouter;
