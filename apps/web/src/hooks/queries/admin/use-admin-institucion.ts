import { useQuery } from "@tanstack/react-query";
import { getAdminInstitucion } from "@/fetchers/admin/institucion";

export const ADMIN_INSTITUCION_QUERY_KEY = ["admin", "institucion"] as const;

export function useAdminInstitucion() {
  return useQuery({
    queryKey: ADMIN_INSTITUCION_QUERY_KEY,
    queryFn: getAdminInstitucion,
  });
}
