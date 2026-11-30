import { InferRouterInputs, InferRouterOutputs } from '@orpc/server';

import accessSettingsRouter from './routers/access-settings';
import accountRouter from './routers/account';
import bookRouter from './routers/book';
import configRouter from './routers/config';
import dashboardRouter from './routers/dashboard';
import externalApiRouter from './routers/external-api';
import externalSystemRouter from './routers/external-system';
import genreRouter from './routers/genre';
import invitationRouter from './routers/invitation';
import mailSettingsRouter from './routers/mail-settings';
import movilidadRouter from './routers/movilidad';
import organizacionRouter from './routers/organizacion';
import personalDataRouter from './routers/personal-data';
import privilegeRouter from './routers/privilege';
import reglaRolRouter from './routers/regla-rol';
import roleRouter from './routers/role';
import systemConfigRouter from './routers/system-config';
import userRouter from './routers/user';

export type Router = typeof router;
export type Inputs = InferRouterInputs<typeof router>;
export type Outputs = InferRouterOutputs<typeof router>;
export const router = {
  accessSettings: accessSettingsRouter,
  account: accountRouter,
  book: bookRouter,
  dashboard: dashboardRouter,
  externalApi: externalApiRouter,
  externalSystem: externalSystemRouter,
  genre: genreRouter,
  invitation: invitationRouter,
  mailSettings: mailSettingsRouter,
  movilidad: movilidadRouter,
  organizacion: organizacionRouter,
  personalData: personalDataRouter,
  privilege: privilegeRouter,
  reglaRol: reglaRolRouter,
  role: roleRouter,
  systemConfig: systemConfigRouter,
  user: userRouter,
  config: configRouter,
};
