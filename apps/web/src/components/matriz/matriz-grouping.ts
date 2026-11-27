import type {
  EjeAccion,
  MatrizFila,
  MatrizResponsable,
  ObjetivoMinisterial,
} from "@/fetchers/grandes-unidades";

export const SIN_EJE_LABEL = "Sin eje asignado";
export const SIN_OBJETIVO_LABEL = "Sin objetivo específico";

export type MatrizObjetivoGroup = {
  key: string;
  label: string;
  filas: MatrizFila[];
};

export type MatrizEjeGroup = {
  key: string;
  label: string;
  color?: string | null;
  objetivos: MatrizObjetivoGroup[];
  totalFilas: number;
};

export function groupMatrizFilas(
  filas: ReadonlyArray<MatrizFila>,
  objetivosCatalogo: ReadonlyArray<ObjetivoMinisterial>,
  ejesCatalogo: ReadonlyArray<EjeAccion> = [],
): MatrizEjeGroup[] {
  const ejeBuckets = new Map<string, MatrizFila[]>();
  const ejeColorByLabel = new Map<string, string>();
  for (const eje of ejesCatalogo) {
    ejeColorByLabel.set(eje.nombre.trim(), eje.color);
  }

  for (const fila of filas) {
    const ejeKey = fila.ejeAccion?.trim() || SIN_EJE_LABEL;
    const list = ejeBuckets.get(ejeKey);
    if (list) {
      list.push(fila);
    } else {
      ejeBuckets.set(ejeKey, [fila]);
    }
  }

  const orderedEjeKeys: string[] = [];
  for (const eje of ejesCatalogo) {
    const name = eje.nombre.trim();
    if (ejeBuckets.has(name) && !orderedEjeKeys.includes(name)) {
      orderedEjeKeys.push(name);
    }
  }
  for (const key of ejeBuckets.keys()) {
    if (key !== SIN_EJE_LABEL && !orderedEjeKeys.includes(key)) {
      orderedEjeKeys.push(key);
    }
  }
  if (ejeBuckets.has(SIN_EJE_LABEL)) {
    orderedEjeKeys.push(SIN_EJE_LABEL);
  }

  const objetivoOrderByEje = new Map<string, string[]>();
  for (const obj of objetivosCatalogo) {
    const ejeKey = obj.ejeAccion?.trim() || SIN_EJE_LABEL;
    const list = objetivoOrderByEje.get(ejeKey) ?? [];
    if (!list.includes(obj.objetivo)) {
      list.push(obj.objetivo);
    }
    objetivoOrderByEje.set(ejeKey, list);
  }

  return orderedEjeKeys.map((ejeKey) => {
    const ejeFilas = ejeBuckets.get(ejeKey) ?? [];
    const objBuckets = new Map<string, MatrizFila[]>();

    for (const fila of ejeFilas) {
      const objLabel = fila.objetivoEstrategico?.trim() || SIN_OBJETIVO_LABEL;
      const list = objBuckets.get(objLabel);
      if (list) {
        list.push(fila);
      } else {
        objBuckets.set(objLabel, [fila]);
      }
    }

    const catalogOrder = objetivoOrderByEje.get(ejeKey) ?? [];
    const orderedObjKeys: string[] = [];
    for (const catObj of catalogOrder) {
      if (objBuckets.has(catObj) && !orderedObjKeys.includes(catObj)) {
        orderedObjKeys.push(catObj);
      }
    }
    for (const key of objBuckets.keys()) {
      if (key !== SIN_OBJETIVO_LABEL && !orderedObjKeys.includes(key)) {
        orderedObjKeys.push(key);
      }
    }
    if (objBuckets.has(SIN_OBJETIVO_LABEL)) {
      orderedObjKeys.push(SIN_OBJETIVO_LABEL);
    }

    const objetivos = orderedObjKeys.map((objKey) => ({
      key: `${ejeKey}::${objKey}`,
      label: objKey,
      filas: objBuckets.get(objKey) ?? [],
    }));

    return {
      key: ejeKey,
      label: ejeKey,
      color: ejeColorByLabel.get(ejeKey) ?? null,
      objetivos,
      totalFilas: ejeFilas.length,
    };
  });
}

export function formatMatrizFolio(
  fila: Pick<MatrizFila, "orderFolio" | "number">,
  projectSlug?: string,
): string | null {
  if (fila.orderFolio) return fila.orderFolio;
  if (fila.number != null) {
    const prefix = projectSlug ? projectSlug.toUpperCase() : "ORD";
    return `${prefix}-${fila.number}`;
  }
  return null;
}

import { formatPersonaNombre } from "@/lib/persona-nombre";

export function formatMatrizResponsable(
  responsable: MatrizResponsable | null,
): string | null {
  if (!responsable) return null;
  return (
    formatPersonaNombre({
      grado: responsable.grado,
      apellidos: responsable.apellidos,
      nombres: responsable.nombres,
      nombreCompleto: responsable.name,
      cedula: responsable.cedula,
      tieneCedula: Boolean(
        responsable.cedula ||
        responsable.grado ||
        responsable.apellidos ||
        responsable.nombres ||
        responsable.personaId,
      ),
    }).display || null
  );
}
