import { useLocation, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { useCurrentUser } from "@/hooks/queries/user/use-current-user";

const SECURITY_PATH = "/dashboard/settings/account/security";

/** Si el admin asignó una contraseña temporal, lleva al usuario a cambiarla. */
export function ForcePasswordChange() {
  const { data: currentUser } = useCurrentUser();
  const location = useLocation();
  const navigate = useNavigate();
  const mustChange = Boolean(currentUser?.debeCambiarContrasena);

  useEffect(() => {
    if (mustChange && location.pathname !== SECURITY_PATH) {
      navigate({ to: SECURITY_PATH });
    }
  }, [mustChange, location.pathname, navigate]);

  return null;
}
