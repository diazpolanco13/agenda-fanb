import { create } from "zustand";

export type GradoCatalogoEntry = {
  nombre: string;
  nombreNormalizado: string;
  abreviatura: string;
};

export type PublicInstitucionState = {
  nombreInstitucion: string;
  nombreApp: string;
  marcaCorta: string;
  subtitulo: string;
  pie: string;
  logoUrl: string;
  zonaHoraria: string;
  parteDiarioHora: string;
  parteDiarioZonaHoraria: string;
  parteDiarioActivo: boolean;
  altoContrastePorDefecto?: boolean;
  grados?: GradoCatalogoEntry[];
};

export const NEUTRAL_INSTITUCION_DEFAULTS: PublicInstitucionState = {
  nombreInstitucion: "",
  nombreApp: "Agenda",
  marcaCorta: "Agenda",
  subtitulo: "",
  pie: "Uso oficial",
  logoUrl: "",
  zonaHoraria: "UTC",
  parteDiarioHora: "",
  parteDiarioZonaHoraria: "",
  parteDiarioActivo: true,
  grados: [],
};

type InstitucionStore = PublicInstitucionState & {
  setInstitucion: (next: Partial<PublicInstitucionState>) => void;
};

export const useInstitucionStore = create<InstitucionStore>((set) => ({
  ...NEUTRAL_INSTITUCION_DEFAULTS,
  setInstitucion: (next) => set((prev) => ({ ...prev, ...next })),
}));
