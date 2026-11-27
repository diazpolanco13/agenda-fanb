import { client } from "@kaneo/libs";
import { HttpError } from "@/lib/http-error";
import type { AdminUser } from "./types";

export async function unlinkAdminUserSigefanb(
  userId: string,
): Promise<AdminUser> {
  const response = await client.admin.users[":userId"][
    "desvincular-sigefanb"
  ].$post({
    param: { userId },
  });

  if (!response.ok) {
    throw await HttpError.fromResponse(response);
  }

  return response.json();
}
