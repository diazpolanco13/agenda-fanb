import { describe, expect, it } from "vite-plus/test";
import {
  type MoveDestinationColumn,
  resolveMoveDestinationColumn,
} from "./resolve-move-destination-column";

const DEST_COLUMNS: MoveDestinationColumn[] = [
  { id: "c1", slug: "to-do", name: "Por hacer", position: 0 },
  { id: "c2", slug: "in-progress", name: "En progreso", position: 1 },
  { id: "c3", slug: "revision", name: "En revisión", position: 2 },
  { id: "c4", slug: "done", name: "Hecho", position: 3 },
];

describe("resolveMoveDestinationColumn", () => {
  it("usa la columna solicitada explícitamente si existe en el proyecto destino", () => {
    const res = resolveMoveDestinationColumn({
      destinationColumns: DEST_COLUMNS,
      sourceStatus: "to-do",
      requestedStatus: "done",
    });
    expect(res).toEqual({ column: DEST_COLUMNS[3] });
  });

  it("falla si la columna solicitada explícitamente no existe en el destino", () => {
    const res = resolveMoveDestinationColumn({
      destinationColumns: DEST_COLUMNS,
      sourceStatus: "to-do",
      requestedStatus: "inexistente",
    });
    expect("error" in res).toBe(true);
  });

  it("usa la columna equivalente por slug cuando no se solicita explícitamente", () => {
    const res = resolveMoveDestinationColumn({
      destinationColumns: DEST_COLUMNS,
      sourceStatus: "in-progress",
    });
    expect(res).toEqual({ column: DEST_COLUMNS[1] });
  });

  it("usa la columna equivalente por nombre normalizado si el slug difiere", () => {
    const res = resolveMoveDestinationColumn({
      destinationColumns: DEST_COLUMNS,
      sourceStatus: "in-review",
      sourceColumnName: "En Revision",
    });
    expect(res).toEqual({ column: DEST_COLUMNS[2] });
  });

  it("recurre a la primera columna cuando no hay equivalencia por slug ni por nombre", () => {
    const res = resolveMoveDestinationColumn({
      destinationColumns: DEST_COLUMNS,
      sourceStatus: "bloqueada",
      sourceColumnName: "Bloqueada",
    });
    expect(res).toEqual({ column: DEST_COLUMNS[0] });
  });

  it("devuelve error cuando el proyecto destino no tiene columnas", () => {
    const res = resolveMoveDestinationColumn({
      destinationColumns: [],
      sourceStatus: "to-do",
    });
    expect("error" in res).toBe(true);
  });
});
