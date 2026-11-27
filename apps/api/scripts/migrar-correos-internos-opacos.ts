import { asc, eq, gt, sql } from "drizzle-orm";
import {
  collectKnownCedulas,
  maskAuditMetadataRecord,
  maskKnownCedulasInString,
} from "../src/admin/audit/migrar-correos-opacos-helpers";
import db, { getDatabasePool } from "../src/database";
import {
  adminAuditLogTable,
  militarPerfilTable,
  personaSigefanbTable,
  userTable,
} from "../src/database/schema";
import {
  generateOpaqueInternalEmail,
  getInternalEmailDomain,
  getInternalEmailDomains,
  isLegacyCedulaInternalEmail,
} from "../src/utils/internal-email";

const AUDIT_BATCH_SIZE = 500;

async function main() {
  const dryRun = process.argv.includes("--dry-run");
  const targetDomain = getInternalEmailDomain();
  const domains = getInternalEmailDomains();

  const [perfilRows, personaRows] = await Promise.all([
    db
      .select({
        cedula: militarPerfilTable.cedula,
        nacionalidad: militarPerfilTable.nacionalidad,
      })
      .from(militarPerfilTable),
    db
      .select({
        cedula: personaSigefanbTable.cedula,
        nacionalidad: personaSigefanbTable.nacionalidad,
      })
      .from(personaSigefanbTable),
  ]);

  const knownCedulas = collectKnownCedulas([...perfilRows, ...personaRows]);

  const users = await db
    .select({
      id: userTable.id,
      email: userTable.email,
    })
    .from(userTable)
    .orderBy(asc(userTable.id));

  let usersToRename = 0;
  let usersRenamed = 0;

  for (const user of users) {
    if (!isLegacyCedulaInternalEmail(user.email)) {
      continue;
    }
    usersToRename += 1;
    if (dryRun) continue;

    await db.transaction(async (tx) => {
      for (let attempt = 0; attempt < 5; attempt += 1) {
        const candidateEmail = generateOpaqueInternalEmail(targetDomain);
        const [taken] = await tx
          .select({ id: userTable.id })
          .from(userTable)
          .where(eq(sql`lower(${userTable.email})`, candidateEmail))
          .limit(1);
        if (taken) continue;

        await tx
          .update(userTable)
          .set({ email: candidateEmail })
          .where(eq(userTable.id, user.id));
        usersRenamed += 1;
        return;
      }
      throw new Error(
        `No se pudo generar un correo interno opaco único para usuario ${user.id}`,
      );
    });
  }

  let auditRowsScanned = 0;
  let auditRowsToMask = 0;
  let auditRowsMasked = 0;
  let lastAuditId: string | null = null;

  while (true) {
    const batch = await db
      .select({
        id: adminAuditLogTable.id,
        actorEmail: adminAuditLogTable.actorEmail,
        targetLabel: adminAuditLogTable.targetLabel,
        metadata: adminAuditLogTable.metadata,
      })
      .from(adminAuditLogTable)
      .where(lastAuditId ? gt(adminAuditLogTable.id, lastAuditId) : undefined)
      .orderBy(asc(adminAuditLogTable.id))
      .limit(AUDIT_BATCH_SIZE);

    if (batch.length === 0) break;
    lastAuditId = batch[batch.length - 1]?.id ?? null;
    auditRowsScanned += batch.length;

    for (const row of batch) {
      const nextActorEmail = row.actorEmail
        ? maskKnownCedulasInString(row.actorEmail, knownCedulas, domains)
        : row.actorEmail;
      const nextTargetLabel = row.targetLabel
        ? maskKnownCedulasInString(row.targetLabel, knownCedulas, domains)
        : row.targetLabel;
      const maskedMetadata = maskAuditMetadataRecord(
        row.metadata ?? null,
        knownCedulas,
        domains,
      );

      const actorChanged = nextActorEmail !== row.actorEmail;
      const targetChanged = nextTargetLabel !== row.targetLabel;
      const metadataChanged = maskedMetadata.changed;

      if (!actorChanged && !targetChanged && !metadataChanged) {
        continue;
      }

      auditRowsToMask += 1;
      if (dryRun) continue;

      await db
        .update(adminAuditLogTable)
        .set({
          ...(actorChanged ? { actorEmail: nextActorEmail } : {}),
          ...(targetChanged ? { targetLabel: nextTargetLabel } : {}),
          ...(metadataChanged ? { metadata: maskedMetadata.value } : {}),
        })
        .where(eq(adminAuditLogTable.id, row.id));
      auditRowsMasked += 1;
    }

    if (batch.length < AUDIT_BATCH_SIZE) break;
  }

  console.log(
    JSON.stringify(
      {
        dryRun,
        internalDomain: targetDomain,
        knownCedulasCount: knownCedulas.size,
        usersScanned: users.length,
        usersToRename,
        usersRenamed,
        auditRowsScanned,
        auditRowsToMask,
        auditRowsMasked,
      },
      null,
      2,
    ),
  );
}

main()
  .catch((error) => {
    console.error(
      "Error migrando correos internos opacos:",
      error instanceof Error ? error.message : String(error),
    );
    process.exitCode = 1;
  })
  .finally(async () => {
    await getDatabasePool().end();
  });
