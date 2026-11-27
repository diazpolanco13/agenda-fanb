import { and, eq, isNull } from "drizzle-orm";
import { generateVAPIDKeys } from "web-push";
import db from "../database";
import { instanceSettingsTable } from "../database/schema";
import { INSTANCE_SETTINGS_ID } from "../instance-settings/read-stored-settings";
import {
  decryptSecret,
  encryptSecret,
} from "../notification-preferences/secrets";

export function getDefaultVapidSubject(): string {
  return process.env.VAPID_SUBJECT?.trim() || "mailto:admin@localhost";
}

export const DEFAULT_VAPID_SUBJECT = getDefaultVapidSubject();

export type VapidKeys = {
  publicKey: string;
  privateKey: string;
  subject: string;
};

type VapidDatabase = Pick<typeof db, "select" | "insert" | "update">;

let cachedVapidKeys: VapidKeys | null = null;
let inflightVapidPromise: Promise<VapidKeys> | null = null;

export function resetVapidCacheForTests(): void {
  cachedVapidKeys = null;
  inflightVapidPromise = null;
}

async function readVapidRow(database: VapidDatabase) {
  const [row] = await database
    .select({
      vapidPublicKey: instanceSettingsTable.vapidPublicKey,
      vapidPrivateKeyEncrypted: instanceSettingsTable.vapidPrivateKeyEncrypted,
      vapidSubject: instanceSettingsTable.vapidSubject,
    })
    .from(instanceSettingsTable)
    .where(eq(instanceSettingsTable.id, INSTANCE_SETTINGS_ID))
    .limit(1);

  return row ?? null;
}

function hydrateVapidRow(row: {
  vapidPublicKey: string | null;
  vapidPrivateKeyEncrypted: string | null;
  vapidSubject: string | null;
}): VapidKeys | null {
  if (!row.vapidPublicKey || !row.vapidPrivateKeyEncrypted) {
    return null;
  }

  const privateKey = decryptSecret(row.vapidPrivateKeyEncrypted);
  if (!privateKey) {
    return null;
  }

  return {
    publicKey: row.vapidPublicKey,
    privateKey,
    subject: row.vapidSubject?.trim() || getDefaultVapidSubject(),
  };
}

async function loadOrInitializeVapidKeys(
  database: VapidDatabase,
): Promise<VapidKeys> {
  const existing = await readVapidRow(database);
  if (existing) {
    const hydrated = hydrateVapidRow(existing);
    if (hydrated) {
      cachedVapidKeys = hydrated;
      return hydrated;
    }
  }

  const generated = generateVAPIDKeys();
  const encryptedPrivate = encryptSecret(generated.privateKey);
  if (!encryptedPrivate) {
    throw new Error("Failed to encrypt generated VAPID private key");
  }

  await database
    .insert(instanceSettingsTable)
    .values({ id: INSTANCE_SETTINGS_ID })
    .onConflictDoNothing();

  const defaultSubject = getDefaultVapidSubject();

  const [updated] = await database
    .update(instanceSettingsTable)
    .set({
      vapidPublicKey: generated.publicKey,
      vapidPrivateKeyEncrypted: encryptedPrivate,
      vapidSubject: defaultSubject,
    })
    .where(
      and(
        eq(instanceSettingsTable.id, INSTANCE_SETTINGS_ID),
        isNull(instanceSettingsTable.vapidPublicKey),
      ),
    )
    .returning({
      vapidPublicKey: instanceSettingsTable.vapidPublicKey,
      vapidPrivateKeyEncrypted: instanceSettingsTable.vapidPrivateKeyEncrypted,
      vapidSubject: instanceSettingsTable.vapidSubject,
    });

  if (updated?.vapidPublicKey && updated.vapidPrivateKeyEncrypted) {
    const keys: VapidKeys = {
      publicKey: updated.vapidPublicKey,
      privateKey: generated.privateKey,
      subject: updated.vapidSubject?.trim() || defaultSubject,
    };
    cachedVapidKeys = keys;
    return keys;
  }

  // Lost race against another worker initializing VAPID keys concurrently.
  const reread = await readVapidRow(database);
  if (reread) {
    const hydrated = hydrateVapidRow(reread);
    if (hydrated) {
      cachedVapidKeys = hydrated;
      return hydrated;
    }
  }

  throw new Error("Unable to initialize VAPID keys");
}

export async function getOrCreateVapidKeys(
  database: VapidDatabase = db,
): Promise<VapidKeys> {
  if (cachedVapidKeys) {
    return cachedVapidKeys;
  }

  if (database === db) {
    if (!inflightVapidPromise) {
      inflightVapidPromise = loadOrInitializeVapidKeys(database).finally(() => {
        inflightVapidPromise = null;
      });
    }
    return inflightVapidPromise;
  }

  return loadOrInitializeVapidKeys(database);
}
