CREATE TABLE "gran_unidad" (
	"id" text PRIMARY KEY NOT NULL,
	"workspace_id" text NOT NULL,
	"nombre" text NOT NULL,
	"sigla" text NOT NULL,
	"color" text DEFAULT '#4B5D3A' NOT NULL,
	"insignia" text,
	"orden" integer DEFAULT 0 NOT NULL,
	"archivada_en" timestamp,
	"created_at" timestamp DEFAULT (now() AT TIME ZONE 'utc') NOT NULL,
	"updated_at" timestamp DEFAULT (now() AT TIME ZONE 'utc') NOT NULL,
	CONSTRAINT "gran_unidad_ws_sigla_unique" UNIQUE("workspace_id","sigla")
);
--> statement-breakpoint
CREATE TABLE "objetivo_ministerial" (
	"id" text PRIMARY KEY NOT NULL,
	"workspace_id" text NOT NULL,
	"project_id" text,
	"eje_accion" text NOT NULL,
	"objetivo" text NOT NULL,
	"orden" integer DEFAULT 0 NOT NULL,
	"archivado_en" timestamp,
	"created_at" timestamp DEFAULT (now() AT TIME ZONE 'utc') NOT NULL,
	"updated_at" timestamp DEFAULT (now() AT TIME ZONE 'utc') NOT NULL
);
--> statement-breakpoint
CREATE TABLE "tarea_unidad" (
	"id" text PRIMARY KEY NOT NULL,
	"task_id" text NOT NULL,
	"gran_unidad_id" text NOT NULL,
	"estado" text DEFAULT 'pendiente' NOT NULL,
	"porcentaje" integer DEFAULT 0 NOT NULL,
	"nota" text,
	"actualizado_por" text,
	"actualizado_en" timestamp DEFAULT (now() AT TIME ZONE 'utc') NOT NULL,
	CONSTRAINT "tarea_unidad_task_gran_unidad_unique" UNIQUE("task_id","gran_unidad_id")
);
--> statement-breakpoint
ALTER TABLE "task" ADD COLUMN "objetivo_id" text;--> statement-breakpoint
ALTER TABLE "task" ADD COLUMN "eje_accion" text;--> statement-breakpoint
ALTER TABLE "task" ADD COLUMN "objetivo_estrategico" text;--> statement-breakpoint
ALTER TABLE "gran_unidad" ADD CONSTRAINT "gran_unidad_workspace_id_workspace_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspace"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "objetivo_ministerial" ADD CONSTRAINT "objetivo_ministerial_workspace_id_workspace_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspace"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "objetivo_ministerial" ADD CONSTRAINT "objetivo_ministerial_project_id_project_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."project"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "tarea_unidad" ADD CONSTRAINT "tarea_unidad_task_id_task_id_fk" FOREIGN KEY ("task_id") REFERENCES "public"."task"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "tarea_unidad" ADD CONSTRAINT "tarea_unidad_gran_unidad_id_gran_unidad_id_fk" FOREIGN KEY ("gran_unidad_id") REFERENCES "public"."gran_unidad"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "tarea_unidad" ADD CONSTRAINT "tarea_unidad_actualizado_por_user_id_fk" FOREIGN KEY ("actualizado_por") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE cascade;--> statement-breakpoint
CREATE INDEX "gran_unidad_workspace_orden_idx" ON "gran_unidad" USING btree ("workspace_id","orden");--> statement-breakpoint
CREATE INDEX "objetivo_ministerial_ws_project_idx" ON "objetivo_ministerial" USING btree ("workspace_id","project_id","orden");--> statement-breakpoint
CREATE INDEX "tarea_unidad_task_id_idx" ON "tarea_unidad" USING btree ("task_id");--> statement-breakpoint
CREATE INDEX "tarea_unidad_gran_unidad_id_idx" ON "tarea_unidad" USING btree ("gran_unidad_id");--> statement-breakpoint
ALTER TABLE "task" ADD CONSTRAINT "task_objetivo_id_objetivo_ministerial_id_fk" FOREIGN KEY ("objetivo_id") REFERENCES "public"."objetivo_ministerial"("id") ON DELETE set null ON UPDATE cascade;--> statement-breakpoint
CREATE INDEX "task_objetivo_id_idx" ON "task" USING btree ("objetivo_id");--> statement-breakpoint
CREATE INDEX "task_eje_accion_idx" ON "task" USING btree ("eje_accion");