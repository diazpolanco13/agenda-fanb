import { eq } from "drizzle-orm";
import db, { getDatabasePool } from "../src/database";
import { militarPerfilTable, userTable } from "../src/database/schema";
import { normalizeCedulaInput } from "../src/sigefanb/military-assets";
import { obtenerPersonalPorCedulasBatch } from "../src/sigefanb/personal-query";
import { closeSigefanbPools } from "../src/sigefanb/pools";

async function main() {
  const now = new Date();

  const users = await db
    .select({
      id: userTable.id,
      email: userTable.email,
      name: userTable.name,
    })
    .from(userTable);

  const perfiles = await db
    .select({
      userId: militarPerfilTable.userId,
      cedula: militarPerfilTable.cedula,
      sincronizadoEn: militarPerfilTable.sincronizadoEn,
    })
    .from(militarPerfilTable);

  const perfilByUserId = new Map(perfiles.map((p) => [p.userId, p]));

  const validCedulas: string[] = [];
  for (const perfil of perfiles) {
    const normalized = normalizeCedulaInput(perfil.cedula);
    if (normalized) validCedulas.push(normalized);
  }

  const sigefanbMap = await obtenerPersonalPorCedulasBatch(validCedulas);

  let syncedCount = 0;
  let clearedSyncCount = 0;
  let withoutPerfilCount = 0;

  for (const user of users) {
    const perfil = perfilByUserId.get(user.id);
    if (!perfil) {
      withoutPerfilCount += 1;
      continue;
    }

    const normalized = normalizeCedulaInput(perfil.cedula);
    const sigefanbItem = normalized ? sigefanbMap.get(normalized) : undefined;

    if (sigefanbItem) {
      await db.transaction(async (tx) => {
        await tx
          .update(userTable)
          .set({ name: sigefanbItem.nombreCompleto })
          .where(eq(userTable.id, user.id));

        await tx
          .update(militarPerfilTable)
          .set({
            nacionalidad: sigefanbItem.nacionalidad,
            grado: sigefanbItem.grado || null,
            categoria: sigefanbItem.categoria ?? null,
            componente: sigefanbItem.componente,
            unidad: sigefanbItem.unidad,
            cargo: sigefanbItem.cargo ?? null,
            sexo: sigefanbItem.sexo,
            origenBd: sigefanbItem.origenBd ?? null,
            sincronizadoEn: now,
          })
          .where(eq(militarPerfilTable.userId, user.id));
      });
      syncedCount += 1;
    } else {
      await db
        .update(militarPerfilTable)
        .set({ sincronizadoEn: null })
        .where(eq(militarPerfilTable.userId, user.id));
      clearedSyncCount += 1;
    }
  }

  console.log(
    JSON.stringify(
      {
        totalUsers: users.length,
        withPerfil: perfiles.length,
        syncedFromSigefanb: syncedCount,
        syntheticOrNotFoundCleared: clearedSyncCount,
        withoutPerfilDemo: withoutPerfilCount,
      },
      null,
      2,
    ),
  );
}

main()
  .catch((error) => {
    console.error("Error migrando usuarios demo/SIGEFANB:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await closeSigefanbPools();
    await getDatabasePool().end();
  });
