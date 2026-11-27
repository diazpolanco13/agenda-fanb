-- Umbrales configurables del semáforo de seguimiento por Gran Unidad (aditivo, sin datos de unidades)
INSERT INTO "ajuste_institucional" ("id", "workspace_id", "clave", "tipo", "valor", "descripcion", "orden", "activo") VALUES
  ('aj_sem_u_verde_pct', NULL, 'semaforo_unidad.verde_min_pct', 'numero', '80'::jsonb, 'Porcentaje mínimo de cumplimiento promedio para semáforo verde por gran unidad', 160, true),
  ('aj_sem_u_ambar_pct', NULL, 'semaforo_unidad.ambar_min_pct', 'numero', '50'::jsonb, 'Porcentaje mínimo de cumplimiento promedio para semáforo ámbar (inferior es rojo)', 170, true),
  ('aj_sem_u_ambar_dias', NULL, 'semaforo_unidad.ambar_dias_atraso', 'numero', '1'::jsonb, 'Días de atraso en orden vencida que degrada el semáforo de la unidad a ámbar', 180, true),
  ('aj_sem_u_rojo_dias', NULL, 'semaforo_unidad.rojo_dias_atraso', 'numero', '5'::jsonb, 'Días de atraso en orden vencida que dispara semáforo rojo en la unidad', 190, true),
  ('aj_sem_u_rojo_venc', NULL, 'semaforo_unidad.rojo_min_vencidas', 'numero', '2'::jsonb, 'Cantidad mínima de órdenes vencidas abiertas que dispara semáforo rojo (0 desactiva)', 200, true)
ON CONFLICT ("clave") WHERE "workspace_id" IS NULL DO NOTHING;
