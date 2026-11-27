export type MoveDestinationColumn = {
  id: string;
  slug: string;
  name: string;
  position: number;
};

function normalizeColumnName(value: string): string {
  return value.normalize("NFD").replace(/\p{M}/gu, "").trim().toLowerCase();
}

/**
 * Selecciona la columna de destino al mover una tarea a otro proyecto:
 * 1. Si se indicó `requestedStatus`, exige coincidencia exacta por `slug`.
 * 2. Busca coincidencia por `slug` con el estado actual.
 * 3. Busca coincidencia por nombre normalizado con la columna de origen.
 * 4. Usa la primera columna del proyecto de destino.
 */
export function resolveMoveDestinationColumn({
  destinationColumns,
  sourceStatus,
  sourceColumnName,
  requestedStatus,
}: {
  destinationColumns: readonly MoveDestinationColumn[];
  sourceStatus: string;
  sourceColumnName?: string | null;
  requestedStatus?: string | null;
}): { column: MoveDestinationColumn } | { error: string } {
  const [firstColumn] = destinationColumns;
  if (!firstColumn) {
    return {
      error: "El proyecto de destino no tiene columnas configuradas",
    };
  }

  const trimmedRequested = requestedStatus?.trim();
  if (trimmedRequested) {
    const requestedColumn = destinationColumns.find(
      (column) => column.slug === trimmedRequested,
    );
    if (!requestedColumn) {
      return {
        error:
          "La columna seleccionada no es válida para el proyecto de destino",
      };
    }
    return { column: requestedColumn };
  }

  const matchingBySlug = destinationColumns.find(
    (column) => column.slug === sourceStatus,
  );
  if (matchingBySlug) {
    return { column: matchingBySlug };
  }

  if (sourceColumnName?.trim()) {
    const normalizedSourceName = normalizeColumnName(sourceColumnName);
    const matchingByName = destinationColumns.find(
      (column) => normalizeColumnName(column.name) === normalizedSourceName,
    );
    if (matchingByName) {
      return { column: matchingByName };
    }
  }

  return { column: firstColumn };
}
