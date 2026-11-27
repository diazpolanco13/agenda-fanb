ALTER TABLE "user" ADD COLUMN IF NOT EXISTS "debe_cambiar_contrasena" boolean DEFAULT false NOT NULL;
