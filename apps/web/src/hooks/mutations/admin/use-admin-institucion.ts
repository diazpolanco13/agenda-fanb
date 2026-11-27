import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  createAdminAjuste,
  createAdminGrado,
  deleteAdminAjuste,
  deleteAdminGrado,
  deleteAdminInstitucionLogo,
  type UpdateInstitucionStructuredInput,
  updateAdminAjuste,
  updateAdminGrado,
  updateAdminInstitucion,
  uploadAdminInstitucionLogo,
} from "@/fetchers/admin/institucion";
import { ADMIN_INSTITUCION_QUERY_KEY } from "@/hooks/queries/admin/use-admin-institucion";
import { toast } from "@/lib/toast";

function useInvalidateInstitucion() {
  const queryClient = useQueryClient();
  return () => {
    void queryClient.invalidateQueries({
      queryKey: ADMIN_INSTITUCION_QUERY_KEY,
    });
    void queryClient.invalidateQueries({ queryKey: ["config"] });
    void queryClient.invalidateQueries({
      queryKey: ["admin", "user-workspace-options"],
    });
  };
}

export function useUpdateAdminInstitucion() {
  const invalidate = useInvalidateInstitucion();
  return useMutation({
    mutationFn: (input: UpdateInstitucionStructuredInput) =>
      updateAdminInstitucion(input),
    onSuccess: (next) => {
      invalidate();
      toast.success("Configuración institucional guardada");
      return next;
    },
    onError: (error) => {
      toast.error(
        error instanceof Error
          ? error.message
          : "No se pudo guardar la configuración institucional",
      );
    },
  });
}

export function useUploadAdminInstitucionLogo() {
  const invalidate = useInvalidateInstitucion();
  return useMutation({
    mutationFn: (file: File) => uploadAdminInstitucionLogo(file),
    onSuccess: () => {
      invalidate();
      toast.success("Logo institucional actualizado");
    },
    onError: (error) => {
      toast.error(
        error instanceof Error ? error.message : "No se pudo subir el logo",
      );
    },
  });
}

export function useDeleteAdminInstitucionLogo() {
  const invalidate = useInvalidateInstitucion();
  return useMutation({
    mutationFn: () => deleteAdminInstitucionLogo(),
    onSuccess: () => {
      invalidate();
      toast.success("Logo institucional eliminado");
    },
    onError: (error) => {
      toast.error(
        error instanceof Error ? error.message : "No se pudo quitar el logo",
      );
    },
  });
}

export function useCreateAdminAjuste() {
  const invalidate = useInvalidateInstitucion();
  return useMutation({
    mutationFn: createAdminAjuste,
    onSuccess: () => {
      invalidate();
      toast.success("Ajuste creado");
    },
    onError: (error) => {
      toast.error(
        error instanceof Error ? error.message : "No se pudo crear el ajuste",
      );
    },
  });
}

export function useUpdateAdminAjuste() {
  const invalidate = useInvalidateInstitucion();
  return useMutation({
    mutationFn: ({
      id,
      ...json
    }: {
      id: string;
      tipo?: "texto" | "numero" | "booleano" | "json" | "imagen";
      valor?: unknown;
      descripcion?: string | null;
      orden?: number;
      activo?: boolean;
    }) => updateAdminAjuste(id, json),
    onSuccess: () => {
      invalidate();
      toast.success("Ajuste actualizado");
    },
    onError: (error) => {
      toast.error(
        error instanceof Error
          ? error.message
          : "No se pudo actualizar el ajuste",
      );
    },
  });
}

export function useDeleteAdminAjuste() {
  const invalidate = useInvalidateInstitucion();
  return useMutation({
    mutationFn: deleteAdminAjuste,
    onSuccess: () => {
      invalidate();
      toast.success("Ajuste eliminado");
    },
    onError: (error) => {
      toast.error(
        error instanceof Error
          ? error.message
          : "No se pudo eliminar el ajuste",
      );
    },
  });
}

export function useCreateAdminGrado() {
  const invalidate = useInvalidateInstitucion();
  return useMutation({
    mutationFn: createAdminGrado,
    onSuccess: () => {
      invalidate();
      toast.success("Grado agregado al catálogo");
    },
    onError: (error) => {
      toast.error(
        error instanceof Error ? error.message : "No se pudo crear el grado",
      );
    },
  });
}

export function useUpdateAdminGrado() {
  const invalidate = useInvalidateInstitucion();
  return useMutation({
    mutationFn: ({
      id,
      ...json
    }: {
      id: string;
      nombre?: string;
      abreviatura?: string;
      categoria?: string | null;
      familia?: string | null;
      orden?: number;
      activo?: boolean;
    }) => updateAdminGrado(id, json),
    onSuccess: () => {
      invalidate();
      toast.success("Grado actualizado");
    },
    onError: (error) => {
      toast.error(
        error instanceof Error
          ? error.message
          : "No se pudo actualizar el grado",
      );
    },
  });
}

export function useDeleteAdminGrado() {
  const invalidate = useInvalidateInstitucion();
  return useMutation({
    mutationFn: deleteAdminGrado,
    onSuccess: () => {
      invalidate();
      toast.success("Grado eliminado del catálogo");
    },
    onError: (error) => {
      toast.error(
        error instanceof Error ? error.message : "No se pudo eliminar el grado",
      );
    },
  });
}
