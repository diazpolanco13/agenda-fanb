ALTER TABLE "user_ui_preference" ALTER COLUMN "high_contrast" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "user_ui_preference" ALTER COLUMN "high_contrast" DROP NOT NULL;--> statement-breakpoint
UPDATE "user_ui_preference" SET "high_contrast" = NULL WHERE "high_contrast" = false;--> statement-breakpoint
INSERT INTO "ajuste_institucional" ("id","workspace_id","clave","tipo","valor","descripcion","orden","activo")
SELECT 'ajuste-alto-contraste-defecto', NULL, 'accesibilidad.alto_contraste_por_defecto', 'booleano', 'true'::jsonb,
 'Alto contraste por defecto para quien no haya elegido en Ajustes > Accesibilidad (incluye inicio de sesión).', 150, true
WHERE NOT EXISTS (SELECT 1 FROM "ajuste_institucional" WHERE "workspace_id" IS NULL AND "clave" = 'accesibilidad.alto_contraste_por_defecto');
