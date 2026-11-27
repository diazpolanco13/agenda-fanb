CREATE TABLE "eje_accion" (
	"id" text PRIMARY KEY NOT NULL,
	"workspace_id" text NOT NULL,
	"nombre" text NOT NULL,
	"descripcion" text,
	"color" text DEFAULT '#475569' NOT NULL,
	"orden" integer DEFAULT 0 NOT NULL,
	"archivado_en" timestamp,
	"created_at" timestamp DEFAULT (now() AT TIME ZONE 'utc') NOT NULL,
	"updated_at" timestamp DEFAULT (now() AT TIME ZONE 'utc') NOT NULL,
	CONSTRAINT "eje_accion_ws_nombre_unique" UNIQUE("workspace_id","nombre")
);
--> statement-breakpoint
CREATE TABLE "estado_avance_unidad" (
	"id" text PRIMARY KEY NOT NULL,
	"workspace_id" text NOT NULL,
	"nombre" text NOT NULL,
	"color" text DEFAULT '#64748B' NOT NULL,
	"cuenta_como_cumplido" boolean DEFAULT false NOT NULL,
	"excluir_de_promedio" boolean DEFAULT false NOT NULL,
	"porcentaje_por_defecto" integer,
	"orden" integer DEFAULT 0 NOT NULL,
	"archivado_en" timestamp,
	"created_at" timestamp DEFAULT (now() AT TIME ZONE 'utc') NOT NULL,
	"updated_at" timestamp DEFAULT (now() AT TIME ZONE 'utc') NOT NULL,
	CONSTRAINT "estado_avance_unidad_ws_nombre_unique" UNIQUE("workspace_id","nombre")
);
--> statement-breakpoint
ALTER TABLE "tarea_unidad" ALTER COLUMN "estado" SET DEFAULT '';--> statement-breakpoint
ALTER TABLE "objetivo_ministerial" ADD COLUMN "eje_id" text;--> statement-breakpoint
ALTER TABLE "tarea_unidad" ADD COLUMN "estado_id" text;--> statement-breakpoint
ALTER TABLE "task" ADD COLUMN "eje_id" text;--> statement-breakpoint
ALTER TABLE "eje_accion" ADD CONSTRAINT "eje_accion_workspace_id_workspace_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspace"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "estado_avance_unidad" ADD CONSTRAINT "estado_avance_unidad_workspace_id_workspace_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspace"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
CREATE INDEX "eje_accion_ws_orden_idx" ON "eje_accion" USING btree ("workspace_id","orden");--> statement-breakpoint
CREATE INDEX "estado_avance_unidad_ws_orden_idx" ON "estado_avance_unidad" USING btree ("workspace_id","orden");--> statement-breakpoint
ALTER TABLE "objetivo_ministerial" ADD CONSTRAINT "objetivo_ministerial_eje_id_eje_accion_id_fk" FOREIGN KEY ("eje_id") REFERENCES "public"."eje_accion"("id") ON DELETE set null ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "tarea_unidad" ADD CONSTRAINT "tarea_unidad_estado_id_estado_avance_unidad_id_fk" FOREIGN KEY ("estado_id") REFERENCES "public"."estado_avance_unidad"("id") ON DELETE set null ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "task" ADD CONSTRAINT "task_eje_id_eje_accion_id_fk" FOREIGN KEY ("eje_id") REFERENCES "public"."eje_accion"("id") ON DELETE set null ON UPDATE cascade;--> statement-breakpoint
CREATE INDEX "objetivo_ministerial_eje_id_idx" ON "objetivo_ministerial" USING btree ("eje_id");--> statement-breakpoint
CREATE INDEX "tarea_unidad_estado_id_idx" ON "tarea_unidad" USING btree ("estado_id");--> statement-breakpoint
CREATE INDEX "task_eje_id_idx" ON "task" USING btree ("eje_id");