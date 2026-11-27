import { client } from "@kaneo/libs";
import { HttpError } from "@/lib/http-error";
import type { SyncAdminUsersSigefanbResult } from "./types";

export async function syncAdminUsersSigefanb(): Promise<SyncAdminUsersSigefanbResult> {
  const response = await client.admin.users["sincronizar-sigefanb"].$post();

  if (!response.ok) {
    throw await HttpError.fromResponse(response);
  }

  return response.json();
}
