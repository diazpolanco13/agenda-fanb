import { client } from "@kaneo/libs";
import type { InferResponseType } from "hono/client";
import { HttpError } from "@/lib/http-error";

export type AdminUserWorkspaceOptions = InferResponseType<
  (typeof client)["admin"]["users"]["workspace-options"]["$get"],
  200
>;

export async function getAdminUserWorkspaceOptions(): Promise<AdminUserWorkspaceOptions> {
  const response = await client.admin.users["workspace-options"].$get();

  if (!response.ok) {
    throw await HttpError.fromResponse(response);
  }

  return response.json();
}
