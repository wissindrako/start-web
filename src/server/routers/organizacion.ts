import { z } from 'zod';

import { zNivelJerarquico } from '@/features/organizacion/schema';
import {
  cambiarNivelJerarquico,
  dia,
  organigrama,
} from '@/server/organizacion/consultas';
import { protectedProcedure } from '@/server/orpc';

const tags = ['organizacion'];

const zFecha = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .optional();

const reader = protectedProcedure({
  permission: { organizacion: ['read'] },
});

const editor = protectedProcedure({
  permission: { organizacion: ['update'] },
});

export default {
  // The organic structure on a date (today by default): who heads each
  // dependency, people, posts and vacancies
  organigrama: reader
    .route({ method: 'GET', path: '/organizacion/estructura', tags })
    .input(z.object({ fecha: zFecha }))
    .handler(({ context, input }) => organigrama(context.db, dia(input.fecha))),

  // Hierarchical level of a dependency (null: inherits its parent's)
  nivelJerarquico: editor
    .route({
      method: 'PATCH',
      path: '/organizacion/dependencias/{id}/nivel-jerarquico',
      tags,
    })
    .input(
      z.object({
        id: z.string().uuid(),
        nivelJerarquico: zNivelJerarquico.nullable(),
      })
    )
    .handler(({ context, input }) =>
      cambiarNivelJerarquico(context.db, input.id, input.nivelJerarquico)
    ),
};
