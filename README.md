# AGENDA

AGENDA es un gestor de la agenda ministerial del MPPD: calendario, proyectos y tareas, compromisos y acuerdos, tablero de seguimiento, roles, actas y usuarios identificados a partir de SIGEFANB.

Este repositorio es un fork de [Kaneo](https://github.com/usekaneo/kaneo) 2.50.0. Se conservan la [licencia MIT](LICENSE) y la atribución al proyecto original.

## Stack

- Web: React 19, Vite, Tailwind CSS 4 y TanStack
- API: Hono, Drizzle, PostgreSQL y better-auth
- Entorno de desarrollo: Node 24 y pnpm

## Desarrollo local

1. Instala Node 24, [pnpm](https://pnpm.io) y Docker.
2. Copia `.env.example` a `.env` y completa los valores vacíos (contraseña de PostgreSQL, `AUTH_SECRET` y demás). No subas `.env` ni ningún archivo de credenciales.
3. Levanta PostgreSQL, por ejemplo:

```bash
docker compose -f compose.local.yml up -d postgres
```

4. Instala dependencias y arranca API y frontend en modo desarrollo:

```bash
pnpm install
pnpm dev
```

Por defecto, la API queda en `http://localhost:1337` y el frontend en `http://localhost:5173`.

## Despliegue

En el servidor se publica con el comando `agenda-deploy` (sin argumentos publica web y API; también acepta `web`, `api`, `status` o `rollback`). El comando construye el árbol de trabajo actual y, si el build falla, el sitio público no cambia. Las credenciales, los archivos `.env` y los respaldos de la base de datos no se versionan en este repositorio.

## Licencia

El código heredado de Kaneo se distribuye bajo la licencia MIT. Véase [LICENSE](LICENSE). Copyright (c) 2024 Andrej Acevski y colaboradores de Kaneo.
