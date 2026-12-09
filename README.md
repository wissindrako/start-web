<h1 align="center"><img src=".github/assets/thumbnail.png" alt="Start UI Web" /></h1>

🚀 Start UI <small>[web]</small> is an opinionated frontend starter repository created & maintained by the [BearStudio Team](https://www.bearstudio.fr/team) and other contributors.
It represents our team's up-to-date stack that we use when creating web apps for our clients.


## Technologies

<div align="center" style="margin: 0 0 16px 0"><img src=".github/assets/tech-logos.png" alt="Technologies logos of the starter" /></div>

[⚙️ Node.js](https://nodejs.org), [🟦 TypeScript](https://www.typescriptlang.org/), [⚛️ React](https://react.dev/), [📦 TanStack Start](https://tanstack.com/start), [💨 Tailwind CSS](https://tailwindcss.com/), [🧩 shadcn/ui](https://ui.shadcn.com/), [📋 React Hook Form](https://react-hook-form.com/), [🔌 oRPC](https://orpc.unnoq.com/), [🛠 Prisma](https://www.prisma.io/), [🔐 Better Auth](https://www.better-auth.com/), [📚 Storybook](https://storybook.js.org/), [🧪 Vitest](https://vitest.dev/), [🎭 Playwright](https://playwright.dev/)

## Documentation

For detailed information on how to use this project, please refer to the [documentation](https://docs.web.start-ui.com). The documentation contains all the necessary information on installation, usage, and some guides.

## Requirements

* [Node.js](https://nodejs.org) >= 22.13
* [pnpm](https://pnpm.io/)
* [Docker](https://www.docker.com/) (or a [PostgreSQL](https://www.postgresql.org/) database)

## Getting Started

```bash
pnpm create start-ui -t web myApp
```

That will scaffold a new folder with the latest version of 🚀 Start UI <small>[web]</small> 🎉

## Setup your IDE

- VS Code
```bash
cp .vscode/settings.example.json .vscode/settings.json
```

- Zed
```bash
cp .zed/settings.example.json .zed/settings.json
```

## Installation

```bash
cp .env.example .env  # Setup your env variables
pnpm install          # Install dependencies
pnpm dk:init          # Start PostgreSQL (MinIO and Maildev are shared projects, see below)
pnpm db:init          # Apply the migrations and seed the database
```

> [!NOTE]
> **Don't want to use docker?**
>
> Setup a PostgreSQL database (locally or online) and replace the **DATABASE_URL** environment variable. Then you can run `pnpm db:init` to apply the migrations and seed your database. Schema changes and migrations: see [docs/database.md](docs/database.md).

## Run

```bash
pnpm dk:start # Only if your Docker containers are not running
pnpm dev
```

## Configuración inicial (paso a paso)

Seguí estos pasos para correr el proyecto desde cero en una máquina nueva.

**1. Prerrequisitos**

Asegurate de tener instalado:
- [Node.js](https://nodejs.org) >= 22.13
- [pnpm](https://pnpm.io/) — `npm install -g pnpm`
- [Docker Desktop](https://www.docker.com/)

**2. Clonar y configurar**

```bash
git clone <repo-url>
cd <carpeta-del-proyecto>
cp .env.example .env
```

Abrí `.env` y configurá como mínimo:
- `AUTH_SECRET` — generalo con `npx @better-auth/cli@latest secret`
- Las credenciales de base de datos y MinIO pueden dejarse con los valores por defecto si usás Docker

**3. Instalar dependencias**

```bash
pnpm install
```

**4. Levantar infraestructura e inicializar la base de datos**

```bash
pnpm dk:init   # Levanta PostgreSQL (MinIO y Maildev son proyectos compartidos aparte)
               # También crea el bucket de MinIO en el primer arranque
pnpm db:init   # Aplica las migraciones y ejecuta el seed inicial (ver docs/database.md)
```

**5. Configurar el IDE**

```bash
# VS Code
cp .vscode/settings.example.json .vscode/settings.json
```

**6. Iniciar el servidor de desarrollo**

```bash
pnpm dev
```

La app estará disponible en [http://localhost:3001](http://localhost:3001).

Las credenciales del administrador por defecto las crea el seed — revisá `prisma/seed.ts` para ver el email y la contraseña.

> **Las próximas veces** solo necesitás: `pnpm dk:start` (si Docker no está corriendo) y luego `pnpm dev`.

## Crear un nuevo módulo

Ver la guía completa con ejemplos de código, checklist y módulos de referencia en [docs/new-module.md](docs/new-module.md).




### Emails in development

#### Maildev to catch emails

In development, the emails will not be sent and will be caught by [maildev](https://github.com/maildev/maildev) which runs as a Docker container shared with the other local systems, from its own project outside the repo (`docker compose -f E:\Desarrollo\maildev\docker-compose.yml up -d`; development only, never on the server).

The maildev UI is available at [localhost:1080](http://localhost:1080).

### Files (MinIO)

MinIO is shared too and runs from its own project (`docker compose -f E:\Desarrollo\minio\docker-compose.yml up -d`). Its `setup` service creates this system's bucket (`S3_BUCKET_NAME`, public download) and its own user, allowed only on that bucket: copy that user's key and secret from `E:\Desarrollo\minio\.env` (`NUCLEO_ACCESS_KEY_ID`, `NUCLEO_SECRET_ACCESS_KEY`) to `S3_ACCESS_KEY_ID` and `S3_SECRET_ACCESS_KEY`, and set `VITE_S3_ENABLED=true`.

How files are stored and served (since 09/12/2026):

- **The database keeps only the object's key** (`users/<uuid>.png`, `system/<uuid>.png`, `books/<uuid>.jpg`), never the
  bucket's URL: `user.image` / `imageThumbnail`, `system_config.logoUrl` (the column keeps its old name) and
  `book.coverId`. A full `http(s)://` URL is still accepted and shown as it is (e.g. an image from another provider).
- **This server serves them at `/files/<key>`** (`src/routes/files.$.ts`, `src/server/files.ts`), reading the bucket
  with its own credentials: only the `users/`, `system/` and `books/` prefixes, no `..`. Profile images and the logo
  are public (the logo shows on the login page, and other systems show the profile image from their own pages);
  book covers need a session with `book: read`. Keys with a uuid name are cached for good (`immutable`), others by
  ETag. The screens build the address with `fileUrl()` (`src/lib/storage.ts`); the host of MinIO no longer matters
  to the browser except for uploading.
- **Other systems** get the profile image in the OpenID Connect `picture` claim (userinfo) as an absolute URL,
  `${VITE_BASE_URL}/files/<key>`, built when asked (`customUserInfoClaims` in `src/server/auth.tsx`).
- **Uploads still go straight from the browser to MinIO** (better-upload, presigned URL at `S3_HOST`), so in network
  mode MinIO must still be reachable on the LAN to upload.
- **Data saved as URLs before**: `pnpm db:archivos-clave` shows what it would convert and `--aplicar` saves it
  (idempotent; external URLs are left alone).
- **The bucket can become private**: nothing reads it from the browser any more. That is done in the MinIO project
  (`E:\Desarrollo\minio\setup.sh`: drop the anonymous download policy on `default`); uploads keep working because
  they use presigned URLs. `VITE_S3_BUCKET_PUBLIC_URL` is obsolete: it only switches storage on when
  `VITE_S3_ENABLED` is missing; replace it with `VITE_S3_ENABLED=true`.

#### Preview emails

Emails templates are built with `react-email` components in the `src/emails` folder.

You can preview an email template at `http://localhost:3004/api/dev/email/{template}` where `{template}` is the name of the template file in the `src/emails/templates` folder.

Example: [Login Code](http://localhost:3004/api/dev/email/login-code)

##### Email translation preview

Add the language in the preview url like `http://localhost:3004/api/dev/email/{template}?language={language}` where `{language}` is the language key (`en`, `fr`, ...)

#### Email props preview

You can add search params to the preview url to pass as props to the template.
`http://localhost:3004/api/dev/email/{template}/?{propsName}={propsValue}`

### OpenAPI Documentation for the API

You can access the API documentation via the OpenAPI interface at:

`http://localhost:3004/api/openapi/app`

This interface allows you to:

* View complete and up-to-date documentation of all backend endpoints exposed by the API.

* Understand request and response formats for each route.

* Facilitate development and debugging by testing endpoints directly from the interface, without needing the frontend.

### Generate custom icons components from svg files

Put the custom svg files into the `src/components/icons/svg-sources` folder and then run the following command:

```bash
pnpm gen:icons
```

If you want to use the same set of custom duotone icons that Start UI is already using, checkout
[Phosphor](https://phosphoricons.com/)

> [!WARNING]
> All svg icons should be svg files prefixed by `icon-` (example: `icon-externel-link`) with **square size** and **filled with `#000` color** (will be replaced by `currentColor`).

### E2E Tests

E2E tests are setup with Playwright.

```sh
pnpm e2e:setup  # Setup context to be used across test for more efficient execution 
pnpm e2e        # Run tests in headless mode, this is the command executed in CI
pnpm e2e:ui     # Open a UI which allow you to run specific tests and see test execution
```

> [!WARNING]
> The generated e2e context files contain authentication logic. If you make changes to your local database instance, you should re-run `pnpm e2e:setup`. It will be run automatically in a CI context.
## Production

```bash
pnpm install
pnpm storybook:build # Optional: Will expose the Storybook at `/storybook`
pnpm build
pnpm start
```

## Show hint on development environments

Setup the `VITE_ENV_NAME` env variable with the name of the environment.

```
VITE_ENV_NAME="staging"
VITE_ENV_EMOJI="🔬"
VITE_ENV_COLOR="teal"
```

## FAQ

<details><summary><strong>git detect a lot of changes inside my <code>.husky</code> folder</strong></summary>
<p>
You probably have updated your branch with lefthook installed instead of husky. Follow these steps to fix
your hooks issue:
<ul>
  <li><code>git config --unset core.hooksPath</code></li>
  <li><code>rm -rf ./.husky</code></li>
  <li><code>pnpm install</code></li>
</ul>

From now husky should have been removed; and lefthook should run your hooks correctly.
</p>
</details>
