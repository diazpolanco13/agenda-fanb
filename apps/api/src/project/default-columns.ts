export type DefaultProjectColumn = {
  readonly name: string;
  readonly slug: string;
  readonly position: number;
  readonly isFinal: boolean;
};

const SPANISH_DEFAULT_COLUMNS: readonly DefaultProjectColumn[] = [
  { name: "Por hacer", slug: "to-do", position: 0, isFinal: false },
  { name: "En progreso", slug: "in-progress", position: 1, isFinal: false },
  { name: "En revisión", slug: "in-review", position: 2, isFinal: false },
  { name: "Hecho", slug: "done", position: 3, isFinal: true },
];

const ENGLISH_DEFAULT_COLUMNS: readonly DefaultProjectColumn[] = [
  { name: "To Do", slug: "to-do", position: 0, isFinal: false },
  { name: "In Progress", slug: "in-progress", position: 1, isFinal: false },
  { name: "In Review", slug: "in-review", position: 2, isFinal: false },
  { name: "Done", slug: "done", position: 3, isFinal: true },
];

/**
 * Resuelve las columnas por defecto de un proyecto nuevo según el idioma
 * del usuario o de la instancia, conservando siempre los slugs internos
 * (`to-do`, `in-progress`, `in-review`, `done`).
 */
export function getDefaultProjectColumns(
  locale?: string | null,
): readonly DefaultProjectColumn[] {
  const primaryTag = (locale ?? "")
    .split(",")[0]
    ?.split(";")[0]
    ?.trim()
    .toLowerCase();

  if (primaryTag?.startsWith("en")) {
    return ENGLISH_DEFAULT_COLUMNS;
  }

  return SPANISH_DEFAULT_COLUMNS;
}
