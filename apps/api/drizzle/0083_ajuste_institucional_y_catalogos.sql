CREATE TABLE "ajuste_institucional" (
	"id" text PRIMARY KEY NOT NULL,
	"workspace_id" text,
	"clave" text NOT NULL,
	"tipo" text DEFAULT 'texto' NOT NULL,
	"valor" jsonb NOT NULL,
	"descripcion" text,
	"orden" integer DEFAULT 0 NOT NULL,
	"activo" boolean DEFAULT true NOT NULL,
	"updated_by" text,
	"created_at" timestamp DEFAULT (now() AT TIME ZONE 'utc') NOT NULL,
	"updated_at" timestamp DEFAULT (now() AT TIME ZONE 'utc') NOT NULL
);
--> statement-breakpoint
CREATE TABLE "componente_catalogo" (
	"id" text PRIMARY KEY NOT NULL,
	"codigo" text NOT NULL,
	"nombre" text NOT NULL,
	"logo_url" text,
	"orden" integer DEFAULT 0 NOT NULL,
	"activo" boolean DEFAULT true NOT NULL,
	"created_at" timestamp DEFAULT (now() AT TIME ZONE 'utc') NOT NULL,
	"updated_at" timestamp DEFAULT (now() AT TIME ZONE 'utc') NOT NULL,
	CONSTRAINT "componente_catalogo_codigo_unique" UNIQUE("codigo")
);
--> statement-breakpoint
CREATE TABLE "grado_catalogo" (
	"id" text PRIMARY KEY NOT NULL,
	"nombre" text NOT NULL,
	"nombre_normalizado" text NOT NULL,
	"abreviatura" text NOT NULL,
	"categoria" text,
	"familia" text,
	"orden" integer DEFAULT 0 NOT NULL,
	"activo" boolean DEFAULT true NOT NULL,
	"created_at" timestamp DEFAULT (now() AT TIME ZONE 'utc') NOT NULL,
	"updated_at" timestamp DEFAULT (now() AT TIME ZONE 'utc') NOT NULL,
	CONSTRAINT "grado_catalogo_nombre_normalizado_unique" UNIQUE("nombre_normalizado")
);
--> statement-breakpoint
ALTER TABLE "instance_role" ADD COLUMN "ve_confidencial" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "instance_role" ADD COLUMN "aprueba_ordenes" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "instance_role" ADD COLUMN "recibe_escalamiento" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "instance_role" ADD COLUMN "restringido_a_asignadas" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "order_escalation_sent" ADD COLUMN "level_nombre" text;--> statement-breakpoint
ALTER TABLE "order_escalation_sent" ADD COLUMN "horas_umbral" integer;--> statement-breakpoint
ALTER TABLE "ajuste_institucional" ADD CONSTRAINT "ajuste_institucional_workspace_id_workspace_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspace"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "ajuste_institucional" ADD CONSTRAINT "ajuste_institucional_updated_by_user_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE cascade;--> statement-breakpoint
CREATE INDEX "ajuste_institucional_workspace_idx" ON "ajuste_institucional" USING btree ("workspace_id");--> statement-breakpoint
CREATE INDEX "ajuste_institucional_clave_idx" ON "ajuste_institucional" USING btree ("clave");--> statement-breakpoint
CREATE UNIQUE INDEX "ajuste_institucional_instance_clave_uidx" ON "ajuste_institucional" USING btree ("clave") WHERE "ajuste_institucional"."workspace_id" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "ajuste_institucional_ws_clave_uidx" ON "ajuste_institucional" USING btree ("workspace_id","clave") WHERE "ajuste_institucional"."workspace_id" is not null;--> statement-breakpoint
CREATE INDEX "componente_catalogo_orden_idx" ON "componente_catalogo" USING btree ("orden");--> statement-breakpoint
CREATE INDEX "grado_catalogo_orden_idx" ON "grado_catalogo" USING btree ("orden");--> statement-breakpoint
UPDATE "instance_role" SET "ve_confidencial" = true, "aprueba_ordenes" = true, "recibe_escalamiento" = true, "restringido_a_asignadas" = false WHERE "name" IN ('ministro', 'jefe_despacho');--> statement-breakpoint
UPDATE "instance_role" SET "ve_confidencial" = false, "aprueba_ordenes" = false, "recibe_escalamiento" = false, "restringido_a_asignadas" = true WHERE "name" = 'responsable';--> statement-breakpoint
UPDATE "instance_role" SET "ve_confidencial" = false, "aprueba_ordenes" = false, "recibe_escalamiento" = false, "restringido_a_asignadas" = false WHERE "name" IN ('secretaria', 'consulta');--> statement-breakpoint
INSERT INTO "ajuste_institucional" ("id", "workspace_id", "clave", "tipo", "valor", "descripcion", "orden", "activo") VALUES
  ('aj_inst_nombre', NULL, 'institucion.nombre', 'texto', '"Ministerio del Poder Popular para la Defensa"'::jsonb, 'Nombre oficial de la institución', 10, true),
  ('aj_inst_app_nombre', NULL, 'institucion.app_nombre', 'texto', '"Agenda Ministerial"'::jsonb, 'Nombre principal de la aplicación', 20, true),
  ('aj_inst_marca_corta', NULL, 'institucion.marca_corta', 'texto', '"SIGEFANB"'::jsonb, 'Etiqueta corta del sistema o plataforma', 30, true),
  ('aj_inst_subtitulo', NULL, 'institucion.subtitulo', 'texto', '"Ministerio del Poder Popular para la Defensa"'::jsonb, 'Subtítulo mostrado en el panel de acceso', 40, true),
  ('aj_inst_pie', NULL, 'institucion.pie', 'texto', '"Ministerio del Poder Popular para la Defensa · Uso oficial"'::jsonb, 'Pie de página en la pantalla de acceso', 50, true),
  ('aj_inst_logo_url', NULL, 'institucion.logo_url', 'imagen', '"/marca/mppd.png"'::jsonb, 'URL o ruta pública del escudo o logo institucional', 60, true),
  ('aj_inst_logo_key', NULL, 'institucion.logo_object_key', 'texto', '""'::jsonb, 'Clave del objeto en almacenamiento S3 para el logo institucional', 65, true),
  ('aj_inst_membrete_l1', NULL, 'institucion.membrete_linea1', 'texto', '"REPÚBLICA BOLIVARIANA DE VENEZUELA"'::jsonb, 'Primera línea del membrete en actas PDF', 70, true),
  ('aj_inst_membrete_l2', NULL, 'institucion.membrete_linea2', 'texto', '"MINISTERIO DEL PODER POPULAR PARA LA DEFENSA"'::jsonb, 'Segunda línea del membrete en actas PDF', 80, true),
  ('aj_inst_membrete_l3', NULL, 'institucion.membrete_linea3', 'texto', '"DESPACHO DEL MINISTRO · ACTA DE ACUERDOS Y ÓRDENES"'::jsonb, 'Tercera línea del membrete en actas PDF', 90, true),
  ('aj_inst_membrete_pie', NULL, 'institucion.membrete_pie', 'texto', '"Uso oficial · Sistema AGENDA · MPPD"'::jsonb, 'Texto del pie de página en actas PDF', 100, true),
  ('aj_esc_umbral_amarillo', NULL, 'escalamiento.umbral_amarillo_horas', 'numero', '48'::jsonb, 'Horas previas al vencimiento para semáforo amarillo en órdenes', 110, true),
  ('aj_esc_niveles', NULL, 'escalamiento.niveles', 'json', '[{"id":"t0_jefe_despacho","clave":"t0_jefe_despacho","nombre":"Escalamiento al vencimiento (T+0)","horasTrasVencimiento":0,"rolesDestinatarios":["jefe_despacho"],"orden":1,"activo":true},{"id":"t48_ministro","clave":"t48_ministro","nombre":"Escalamiento crítico (T+48h)","horasTrasVencimiento":48,"rolesDestinatarios":["ministro"],"orden":2,"activo":true}]'::jsonb, 'Niveles ordenados de escalamiento tras vencimiento de órdenes', 120, true),
  ('aj_pd_activo', NULL, 'parte_diario.activo', 'booleano', 'true'::jsonb, 'Habilita el envío automático del parte diario', 130, true),
  ('aj_pd_hora', NULL, 'parte_diario.hora', 'texto', '"06:30"'::jsonb, 'Hora programada (HH:mm) del parte diario', 140, true),
  ('aj_pd_tz', NULL, 'parte_diario.zona_horaria', 'texto', '"America/Caracas"'::jsonb, 'Zona horaria IANA para parte diario y cortes del día', 150, true)
ON CONFLICT ("clave") WHERE "workspace_id" IS NULL DO NOTHING;--> statement-breakpoint
INSERT INTO "grado_catalogo" ("id", "nombre", "nombre_normalizado", "abreviatura", "categoria", "familia", "orden", "activo") VALUES
  ('gr_gj', 'General en Jefe', 'general en jefe', 'G/J', 'Oficial General', 'general', 10, true),
  ('gr_mg', 'Mayor General', 'mayor general', 'M/G', 'Oficial General', 'general', 20, true),
  ('gr_gd', 'General de División', 'general de division', 'G/D', 'Oficial General', 'general', 30, true),
  ('gr_gb', 'General de Brigada', 'general de brigada', 'G/B', 'Oficial General', 'general', 40, true),
  ('gr_aj', 'Almirante en Jefe', 'almirante en jefe', 'A/J', 'Oficial Almirante', 'almirante', 50, true),
  ('gr_alm', 'Almirante', 'almirante', 'Alm.', 'Oficial Almirante', 'almirante', 60, true),
  ('gr_va', 'Vicealmirante', 'vicealmirante', 'V/A', 'Oficial Almirante', 'almirante', 70, true),
  ('gr_ca', 'Contralmirante', 'contralmirante', 'C/A', 'Oficial Almirante', 'almirante', 80, true),
  ('gr_cnel', 'Coronel', 'coronel', 'Cnel.', 'Oficial Superior', 'coronel', 90, true),
  ('gr_tcnel', 'Teniente Coronel', 'teniente coronel', 'Tcnel.', 'Oficial Superior', 'coronel', 100, true),
  ('gr_may', 'Mayor', 'mayor', 'May.', 'Oficial Superior', 'mayor', 110, true),
  ('gr_cn', 'Capitán de Navío', 'capitan de navio', 'C/N', 'Oficial Superior', 'capitan_naval', 120, true),
  ('gr_cf', 'Capitán de Fragata', 'capitan de fragata', 'C/F', 'Oficial Superior', 'capitan_naval', 130, true),
  ('gr_cc', 'Capitán de Corbeta', 'capitan de corbeta', 'C/C', 'Oficial Superior', 'capitan_naval', 140, true),
  ('gr_cap', 'Capitán', 'capitan', 'Cap.', 'Oficial Subalterno', 'capitan', 150, true),
  ('gr_ptte', 'Primer Teniente', 'primer teniente', 'Ptte.', 'Oficial Subalterno', 'teniente', 160, true),
  ('gr_tte', 'Teniente', 'teniente', 'Tte.', 'Oficial Subalterno', 'teniente', 170, true),
  ('gr_tn', 'Teniente de Navío', 'teniente de navio', 'T/N', 'Oficial Subalterno', 'teniente_naval', 180, true),
  ('gr_tf', 'Teniente de Fragata', 'teniente de fragata', 'T/F', 'Oficial Subalterno', 'teniente_naval', 190, true),
  ('gr_tc', 'Teniente de Corbeta', 'teniente de corbeta', 'T/C', 'Oficial Subalterno', 'teniente_naval', 200, true),
  ('gr_ss', 'Sargento Supervisor', 'sargento supervisor', 'S/S', 'Tropa Profesional', 'sargento', 210, true),
  ('gr_sa', 'Sargento Ayudante', 'sargento ayudante', 'S/A', 'Tropa Profesional', 'sargento', 220, true),
  ('gr_sm1', 'Sargento Mayor de Primera', 'sargento mayor de primera', 'S/M1', 'Tropa Profesional', 'sargento', 230, true),
  ('gr_sm2', 'Sargento Mayor de Segunda', 'sargento mayor de segunda', 'S/M2', 'Tropa Profesional', 'sargento', 240, true),
  ('gr_sm3', 'Sargento Mayor de Tercera', 'sargento mayor de tercera', 'S/M3', 'Tropa Profesional', 'sargento', 250, true),
  ('gr_s1', 'Sargento Primero', 'sargento primero', 'S/1', 'Tropa Profesional', 'sargento', 260, true),
  ('gr_s2', 'Sargento Segundo', 'sargento segundo', 'S/2', 'Tropa Profesional', 'sargento', 270, true),
  ('gr_c1', 'Cabo Primero', 'cabo primero', 'C/1', 'Tropa Alistada', 'cabo', 280, true),
  ('gr_c2', 'Cabo Segundo', 'cabo segundo', 'C/2', 'Tropa Alistada', 'cabo', 290, true)
ON CONFLICT ("nombre_normalizado") DO NOTHING;--> statement-breakpoint
INSERT INTO "componente_catalogo" ("id", "codigo", "nombre", "logo_url", "orden", "activo") VALUES
  ('comp_ejb', 'EJB', 'Ejército Bolivariano', '/marca/ejercito.png', 10, true),
  ('comp_arb', 'ARB', 'Armada Bolivariana', '/marca/armada.png', 20, true),
  ('comp_amb', 'AMB', 'Aviación Militar Bolivariana', '/marca/aviacion.png', 30, true),
  ('comp_gnb', 'GNB', 'Guardia Nacional Bolivariana', '/marca/guardia-nacional.png', 40, true),
  ('comp_mil', 'MIL', 'Milicia Bolivariana', '/marca/milicia.png', 50, true)
ON CONFLICT ("codigo") DO NOTHING;