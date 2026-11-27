import { FileSpreadsheet, Upload } from "lucide-react";
import { type ChangeEvent, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { CsvImportResult } from "@/fetchers/grandes-unidades";
import { toast } from "@/lib/toast";

export type CsvColumnDoc = {
  name: string;
  required?: boolean;
  description: string;
};

type CsvImportDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  columns: ReadonlyArray<CsvColumnDoc>;
  exampleCsv: string;
  onImport: (csv: string) => Promise<CsvImportResult>;
};

export function CsvImportDialog({
  open,
  onOpenChange,
  title,
  description,
  columns,
  exampleCsv,
  onImport,
}: CsvImportDialogProps) {
  const [csvText, setCsvText] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [result, setResult] = useState<CsvImportResult | null>(null);

  const handleFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      setCsvText(text);
      setResult(null);
    } catch {
      toast.error("No se pudo leer el archivo CSV seleccionado.");
    }
  };

  const handleSubmit = async () => {
    const trimmed = csvText.trim();
    if (!trimmed) {
      toast.error("Pega el contenido CSV o selecciona un archivo.");
      return;
    }
    setIsSubmitting(true);
    try {
      const res = await onImport(trimmed);
      setResult(res);
      toast.success(
        `Importación completada: ${res.inserted} creados, ${res.updated} actualizados.`,
      );
      if (res.errors.length === 0) {
        onOpenChange(false);
        setCsvText("");
      }
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Error al importar el CSV.",
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        onOpenChange(next);
        if (!next) {
          setResult(null);
        }
      }}
    >
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <FileSpreadsheet className="size-4 text-primary" />
            {title}
          </DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="rounded-lg border border-border bg-muted/30 p-3 text-xs">
            <p className="mb-1.5 font-medium text-foreground">
              Columnas admitidas (separador coma o punto y coma):
            </p>
            <ul className="space-y-1 text-muted-foreground">
              {columns.map((col) => (
                <li key={col.name} className="flex flex-wrap gap-1.5">
                  <code className="rounded bg-background px-1.5 py-0.5 font-mono text-[11px] text-foreground">
                    {col.name}
                  </code>
                  {col.required ? (
                    <span className="font-medium text-primary">
                      (obligatoria)
                    </span>
                  ) : (
                    <span>(opcional)</span>
                  )}
                  <span>— {col.description}</span>
                </li>
              ))}
            </ul>
            <div className="mt-2.5 flex items-center justify-between gap-2 border-border/60 border-t pt-2">
              <span className="text-[11px] text-muted-foreground">
                Ejemplo genérico:
              </span>
              <Button
                type="button"
                size="xs"
                variant="ghost"
                className="min-h-9 xl:min-h-7"
                onClick={() => {
                  setCsvText(exampleCsv);
                  setResult(null);
                }}
              >
                Usar plantilla de ejemplo
              </Button>
            </div>
            <pre className="mt-1 overflow-x-auto rounded bg-background p-2 font-mono text-[11px] text-foreground/90">
              {exampleCsv}
            </pre>
          </div>

          <div className="space-y-2">
            <label className="block font-medium text-xs text-foreground">
              Subir archivo (.csv)
              <input
                type="file"
                accept=".csv,text/csv"
                onChange={(e) => void handleFileChange(e)}
                className="mt-1 block w-full cursor-pointer rounded-md border border-border bg-background px-3 py-2 text-xs text-foreground file:mr-3 file:rounded file:border-0 file:bg-primary/10 file:px-2.5 file:py-1 file:font-medium file:text-xs file:text-primary"
              />
            </label>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="csv-import-textarea"
              className="block font-medium text-xs text-foreground"
            >
              Contenido CSV
            </label>
            <textarea
              id="csv-import-textarea"
              aria-label="Contenido CSV"
              value={csvText}
              onChange={(e) => setCsvText(e.target.value)}
              rows={6}
              placeholder={exampleCsv}
              className="w-full rounded-md border border-border bg-background p-2.5 font-mono text-xs text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
          </div>

          {result ? (
            <div className="rounded-lg border border-border bg-card p-3 text-xs">
              <p className="font-medium text-foreground">
                Creados: {result.inserted} · Actualizados: {result.updated} ·
                Omitidos: {result.skipped}
              </p>
              {result.errors.length > 0 ? (
                <ul className="mt-2 max-h-28 space-y-1 overflow-y-auto text-destructive">
                  {result.errors.map((err) => (
                    <li key={`${err.line}-${err.message}`}>
                      Línea {err.line}: {err.message}
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
          ) : null}
        </div>

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            className="min-h-11 xl:min-h-9"
            onClick={() => onOpenChange(false)}
          >
            Cancelar
          </Button>
          <Button
            type="button"
            disabled={isSubmitting || !csvText.trim()}
            className="min-h-11 xl:min-h-9"
            onClick={() => void handleSubmit()}
          >
            <Upload className="size-3.5" />
            {isSubmitting ? "Importando..." : "Importar CSV"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
