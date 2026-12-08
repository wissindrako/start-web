# Login

Pantalla de ingreso del sistema. El layout lo comparten `/login`, `/login/verify`,
`/login/two-factor`, el two-factor setup y el onboarding.

- **Layout** (`src/features/auth/layout-login.tsx`): imagen de la nebulosa a sangre, dos capas
  de degradado, tarjeta de vidrio centrada y el cohete encima. La clase `dark` en la raíz
  fuerza los tokens oscuros dentro del login; el resto de la app sigue el tema elegido.
- **Formulario** (`src/features/auth/page-login.tsx`): solo presentación. Hooks, validación,
  llamadas a Better Auth, redirecciones y textos de i18n no cambian.
- El segmento **código por correo / contraseña** aparece solo si los ajustes de acceso
  habilitan ambos métodos.
- Las etiquetas de los campos siguen `sr-only` con el texto en el placeholder: `e2e/utils/page.ts`
  localiza el campo por placeholder. Si se agregan etiquetas visibles, ajustar ese helper.
- Capturas: `escritorio.png` (1440×900) y `movil.png` (390×844).
