CREATE TABLE "persona_sigefanb" (
	"id" text PRIMARY KEY NOT NULL,
	"cedula" text NOT NULL,
	"nacionalidad" text DEFAULT 'V' NOT NULL,
	"nombre_completo" text NOT NULL,
	"grado" text,
	"categoria" text,
	"componente" text,
	"unidad" text,
	"cargo" text,
	"sexo" text,
	"foto_url" text,
	"telefono" text,
	"correo" text,
	"origen_bd" text,
	"user_id" text,
	"sincronizado_en" timestamp,
	"created_at" timestamp DEFAULT (now() AT TIME ZONE 'utc') NOT NULL,
	"updated_at" timestamp DEFAULT (now() AT TIME ZONE 'utc') NOT NULL
);
--> statement-breakpoint
ALTER TABLE "militar_perfil" ADD COLUMN "categoria" text;--> statement-breakpoint
ALTER TABLE "militar_perfil" ADD COLUMN "cargo" text;--> statement-breakpoint
ALTER TABLE "militar_perfil" ADD COLUMN "telefono" text;--> statement-breakpoint
ALTER TABLE "militar_perfil" ADD COLUMN "correo" text;--> statement-breakpoint
ALTER TABLE "militar_perfil" ADD COLUMN "origen_bd" text;--> statement-breakpoint
ALTER TABLE "task" ADD COLUMN "responsable_persona_id" text;--> statement-breakpoint
ALTER TABLE "persona_sigefanb" ADD CONSTRAINT "persona_sigefanb_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE cascade;--> statement-breakpoint
CREATE UNIQUE INDEX "persona_sigefanb_cedula_uidx" ON "persona_sigefanb" USING btree ("cedula");--> statement-breakpoint
CREATE INDEX "persona_sigefanb_user_id_idx" ON "persona_sigefanb" USING btree ("user_id");--> statement-breakpoint
ALTER TABLE "task" ADD CONSTRAINT "task_responsable_persona_id_persona_sigefanb_id_fk" FOREIGN KEY ("responsable_persona_id") REFERENCES "public"."persona_sigefanb"("id") ON DELETE set null ON UPDATE cascade;--> statement-breakpoint
CREATE INDEX "task_responsable_persona_id_idx" ON "task" USING btree ("responsable_persona_id");