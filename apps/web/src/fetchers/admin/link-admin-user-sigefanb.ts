import { client } from "@kaneo/libs";
import { HttpError } from "@/lib/http-error";
import type { AdminUser, LinkAdminUserSigefanbRequest } from "./types";

export async function linkAdminUserSigefanb({
  userId,
  ...json
}: LinkAdminUserSigefanbRequest): Promise<AdminUser> {
  const response = await client.admin.users[":userId"][
    "vincular-sigefanb"
  ].$post({
    param: { userId },
    json,
  });

  if (!response.ok) {
    throw await HttpError.fromResponse(response);
  }

  return response.json();
}
