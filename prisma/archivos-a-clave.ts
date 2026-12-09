/**
 * Stored files used to be saved as the bucket's full URL
 * (`http://127.0.0.1:9010/default/users/<uuid>.png`), which breaks when the
 * MinIO host changes (localhost, the local network, a tunnel). Now only the
 * key is saved and the files are served at /files/<key> (src/lib/storage.ts).
 *
 * This turns the system logo and the users' profile images (and thumbnails)
 * that point at this system's bucket (S3_BUCKET_NAME), whatever the host,
 * into their key. Anything else (another site's image, a key already) stays
 * as it is, so it can be run again. Book covers already kept the key.
 *
 *   pnpm db:archivos-clave            shows what would change
 *   pnpm db:archivos-clave --aplicar  saves it
 *
 * It only prints counts and key prefixes, never names or emails.
 */
import { storageKeyFromUrl } from '@/lib/storage';

import { envServer } from '@/env/server';
import { db } from '@/server/db';

const apply = process.argv.includes('--aplicar');
const bucket = envServer.S3_BUCKET_NAME;

type Tally = {
  converted: number;
  keys: number;
  external: number;
  prefixes: Map<string, number>;
};
const tally = (): Tally => ({
  converted: 0,
  keys: 0,
  external: 0,
  prefixes: new Map(),
});

/** The new value of a column, or undefined when it stays as it is */
const convert = (value: string | null, into: Tally) => {
  if (!value) return undefined;
  const key = storageKeyFromUrl(value, bucket);
  if (key) {
    into.converted += 1;
    const prefix = key.split('/')[0]!;
    into.prefixes.set(prefix, (into.prefixes.get(prefix) ?? 0) + 1);
    return key;
  }
  if (/^[a-z]+:/i.test(value)) into.external += 1;
  else into.keys += 1;
  return undefined;
};

const report = (label: string, t: Tally) => {
  const prefixes = [...t.prefixes].map(([p, n]) => `${p}/ ${n}`).join(', ');
  console.info(
    `${label}: ${t.converted} URL del bucket a clave${prefixes ? ` (${prefixes})` : ''}, ` +
      `${t.keys} ya eran clave, ${t.external} URL externas sin tocar`
  );
};

async function main() {
  console.info(
    `Bucket: ${bucket}${apply ? '' : ' (simulación: --aplicar para guardar)'}`
  );

  const logo = tally();
  const configs = await db.systemConfig.findMany({
    select: { id: true, logoUrl: true },
  });
  const configChanges = configs.flatMap((c) => {
    const logoUrl = convert(c.logoUrl, logo);
    return logoUrl ? [{ id: c.id, logoUrl }] : [];
  });

  const image = tally();
  const thumbnail = tally();
  const users = await db.user.findMany({
    select: { id: true, image: true, imageThumbnail: true },
    where: {
      OR: [{ image: { not: null } }, { imageThumbnail: { not: null } }],
    },
  });
  const userChanges = users.flatMap((u) => {
    const data = {
      image: convert(u.image, image),
      imageThumbnail: convert(u.imageThumbnail, thumbnail),
    };
    return data.image || data.imageThumbnail ? [{ id: u.id, data }] : [];
  });

  report('Logo del sistema', logo);
  report('Imagen de perfil', image);
  report('Miniatura de perfil', thumbnail);

  if (!apply) return;
  await db.$transaction([
    ...configChanges.map((c) =>
      db.systemConfig.update({
        where: { id: c.id },
        data: { logoUrl: c.logoUrl },
      })
    ),
    // Straight to the table: better-auth's hooks are not needed here
    ...userChanges.map((u) =>
      db.user.update({ where: { id: u.id }, data: u.data })
    ),
  ]);
  console.info(
    `Guardado: ${configChanges.length} configuración, ${userChanges.length} usuarios`
  );
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
