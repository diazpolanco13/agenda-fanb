import { client } from "@kaneo/libs";
import type { InferRequestType } from "hono/client";
import i18n from "i18next";
import { HttpError } from "@/lib/http-error";

type CreateProjectJson = InferRequestType<
  (typeof client)["project"]["$post"]
>["json"];

export type CreateProjectRequest = CreateProjectJson & {
  confidentialityLevel?: string;
  locale?: string;
};

async function createProject({
  name,
  slug,
  workspaceId,
  icon,
  confidentialityLevel,
  locale,
}: CreateProjectRequest) {
  const resolvedLocale = locale ?? i18n.resolvedLanguage ?? i18n.language;
  const payload = {
    name,
    slug,
    icon,
    workspaceId,
    ...(confidentialityLevel ? { confidentialityLevel } : {}),
    ...(resolvedLocale ? { locale: resolvedLocale } : {}),
  } as CreateProjectJson;

  const response = await client.project.$post({
    json: payload,
  });

  if (!response.ok) {
    throw await HttpError.fromResponse(response);
  }

  const data = await response.json();

  return data;
}

export default createProject;
