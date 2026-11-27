import { eq } from "drizzle-orm";
import db from "../../database";
import {
  militarPerfilTable,
  personaSigefanbTable,
} from "../../database/schema";
import { ApiError } from "../../errors/api-error";
import { maskEmailForAudit } from "../../sigefanb/foto-token";
import { maskCedula } from "../../sigefanb/military-assets";
import type { AdminAuditRequest } from "../audit/admin-audit-request";
import { recordAdminAction } from "../audit/record-admin-action";
import { lockAdminTargetUser } from "../users/lock-admin-target-user";
import { readAdminUser } from "../users/read-admin-user";
import { findMilitarPerfilByUserId } from "../users/sigefanb-link-helpers";

/**
 * Desvincula el perfil militar SIGEFANB de una cuenta existente sin eliminar al usuario.
 */
async function unlinkUserSigefanb(userId: string, audit: AdminAuditRequest) {
  return db.transaction(async (tx) => {
    const target = await lockAdminTargetUser(userId, tx);
    const perfil = await findMilitarPerfilByUserId(tx, userId);

    if (!perfil) {
      throw new ApiError(409, {
        code: "USER_NOT_LINKED",
        message: "Esta cuenta no tiene una cédula SIGEFANB vinculada.",
      });
    }

    await tx
      .delete(militarPerfilTable)
      .where(eq(militarPerfilTable.userId, userId));

    await tx
      .update(personaSigefanbTable)
      .set({ userId: null })
      .where(eq(personaSigefanbTable.userId, userId));

    await recordAdminAction(
      {
        ...audit,
        action: "user.sigefanb_unlinked",
        targetType: "user",
        targetId: target.id,
        targetLabel:
          maskEmailForAudit(target.email, perfil.cedula, perfil.nacionalidad) ??
          target.email,
        metadata: {
          cedula: maskCedula(perfil.cedula, perfil.nacionalidad),
        },
      },
      tx,
    );

    return readAdminUser(userId, tx);
  });
}

export default unlinkUserSigefanb;
