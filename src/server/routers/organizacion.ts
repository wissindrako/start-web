import { z } from 'zod';

import { dia, organigrama } from '@/server/organizacion/consultas';
import { protectedProcedure } from '@/server/orpc';

const tags = ['organizacion'];

const zFecha = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .optional();

const reader = protectedProcedure({
  permission: { organizacion: ['read'] },
});

export default {
  // The organic structure on a date (today by default): who heads each
  // dependency, people, posts and vacancies
  organigrama: reader
    .route({ method: 'GET', path: '/organizacion/estructura', tags })
    .input(z.object({ fecha: zFecha }))
    .handler(({ context, input }) => organigrama(context.db, dia(input.fecha))),
};
