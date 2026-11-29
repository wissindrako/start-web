import 'dayjs/locale/en.js';

import account from './account.json' with { type: 'json' };
import auth from './auth.json' with { type: 'json' };
import book from './book.json' with { type: 'json' };
import buildInfo from './build-info.json' with { type: 'json' };
import common from './common.json' with { type: 'json' };
import components from './components.json' with { type: 'json' };
import dashboard from './dashboard.json' with { type: 'json' };
import demo from './demo.json' with { type: 'json' };
import emails from './emails.json' with { type: 'json' };
import externalSystem from './external-system.json' with { type: 'json' };
import genre from './genre.json' with { type: 'json' };
import invitation from './invitation.json' with { type: 'json' };
import layout from './layout.json' with { type: 'json' };
import movilidad from './movilidad.json' with { type: 'json' };
import organizacion from './organizacion.json' with { type: 'json' };
import personalData from './personal-data.json' with { type: 'json' };
import privilege from './privilege.json' with { type: 'json' };
import role from './role.json' with { type: 'json' };
import systemConfig from './system-config.json' with { type: 'json' };
import user from './user.json' with { type: 'json' };

export default {
  account,
  auth,
  book,
  buildInfo,
  common,
  components,
  dashboard,
  demo,
  emails,
  genre,
  invitation,
  layout,
  'external-system': externalSystem,
  'personal-data': personalData,
  movilidad,
  organizacion,
  privilege,
  role,
  'system-config': systemConfig,
  user,
} as const;
