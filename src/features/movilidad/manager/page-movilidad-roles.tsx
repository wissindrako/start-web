import { ORPCError } from '@orpc/client';
import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { useRouter } from '@tanstack/react-router';
import type { TFunction } from 'i18next';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';

import { orpc } from '@/lib/orpc/client';
import { PAGE_SIZE, parseSortParam, toSortParam } from '@/lib/pagination';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { pagedColumns, PagedTable } from '@/components/ui/paged-table';
import {
  ResponsiveDrawer,
  ResponsiveDrawerContent,
  ResponsiveDrawerDescription,
  ResponsiveDrawerHeader,
  ResponsiveDrawerTitle,
} from '@/components/ui/responsive-drawer';

import { WithPermissions } from '@/features/auth/with-permission';
import {
  Field,
  hoyIso,
  NativeSelect,
  Periodo,
} from '@/features/movilidad/manager/ui';
import { ReglaRolSortKey, reglaRolSortKeys } from '@/features/movilidad/schema';
import {
  PageLayout,
  PageLayoutContent,
  PageLayoutTopBar,
  PageLayoutTopBarTitle,
} from '@/layout/manager/page-layout';
import type { Outputs } from '@/server/router';

export type ReglasSearch = {
  /** Also show the rules that are already closed */
  todas?: boolean;
  page?: number;
  size?: number;
  /** "rol" ascending, "-rol" descending */
  sort?: string;
};

type Regla = Outputs['reglaRol']['pagina']['items'][number];

/**
 * Roles by post: which post (name and/or dependency) gives each role. A role
 * moves to another post by closing its rule and opening a new one; nothing is
 * deleted, so the history shows who had which role when.
 */
export const PageMovilidadRoles = (props: { search: ReglasSearch }) => {
  const { t } = useTranslation(['movilidad']);
  const router = useRouter();
  const { search } = props;
  const fecha = hoyIso();
  // Any change of filter or sort goes back to the first page
  const set = (patch: Partial<ReglasSearch>) =>
    router.navigate({
      to: '.',
      search: (prev: ReglasSearch) => ({
        ...prev,
        page: undefined,
        ...patch,
      }),
      replace: true,
    });

  const sorting = parseSortParam(search.sort, reglaRolSortKeys);

  // One page at a time, filtered and sorted by the server
  const reglas = useQuery(
    orpc.reglaRol.pagina.queryOptions({
      input: {
        fecha,
        todas: !!search.todas,
        page: search.page ?? 1,
        pageSize: search.size ?? PAGE_SIZE,
        sortBy: sorting[0]?.id as ReglaRolSortKey | undefined,
        sortDesc: sorting[0]?.desc,
      },
      placeholderData: keepPreviousData,
    })
  );
  const opciones = useQuery(orpc.reglaRol.opciones.queryOptions());
  const queryClient = useQueryClient();

  // Stable columns: TanStack Table rebuilds its models when they change
  const columns = useMemo(() => reglaColumns(t), [t]);

  const refresh = () =>
    queryClient.invalidateQueries({ queryKey: orpc.reglaRol.key() });
  const onError = (error: Error) =>
    toast.error(
      error instanceof ORPCError && error.message
        ? error.message
        : t('movilidad:roles.error')
    );

  return (
    <PageLayout>
      <PageLayoutTopBar>
        <PageLayoutTopBarTitle>
          {t('movilidad:roles.title')}
        </PageLayoutTopBarTitle>
      </PageLayoutTopBar>
      <PageLayoutContent className="flex flex-col gap-3 pb-20">
        <p className="text-sm text-muted-foreground">
          {t('movilidad:roles.help')}
        </p>
        <WithPermissions permissions={[{ role: ['update'] }]}>
          <NuevaRegla
            opciones={opciones.data}
            onSaved={refresh}
            onError={onError}
          />
        </WithPermissions>
        {/* Filter right above the table it acts on */}
        <div className="flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-2 text-sm text-muted-foreground">
            <input
              type="checkbox"
              checked={!!search.todas}
              onChange={(event) =>
                set({ todas: event.target.checked || undefined })
              }
            />
            {t('movilidad:roles.showAll')}
          </label>
        </div>
        <PagedTable
          query={reglas}
          columns={columns}
          page={search.page ?? 1}
          pageSize={search.size ?? PAGE_SIZE}
          sorting={sorting}
          onSortingChange={(next) => set({ sort: toSortParam(next) })}
          onPageChange={(page) =>
            router.navigate({
              to: '.',
              search: (prev: ReglasSearch) => ({
                ...prev,
                page: page > 1 ? page : undefined,
              }),
              replace: true,
            })
          }
          onPageSizeChange={(size) =>
            set({ size: size === PAGE_SIZE ? undefined : size })
          }
          // With "todas" off the list is filtered to the rules in force, so an
          // empty table means none match; with it on, it means there are none
          filtered={!search.todas}
        />
      </PageLayoutContent>
    </PageLayout>
  );
};

/** Columns of the roles-by-post list: role and start date sort in the server */
const reglaColumns = (t: TFunction<readonly ['movilidad']>) => {
  const column = pagedColumns<Regla>();
  return column.columns([
    column.accessor((item) => item.rol.nombre, {
      id: 'rol',
      header: t('movilidad:roles.columns.role'),
      enableSorting: true,
      meta: { className: 'min-w-40' },
      cell: ({ row }) => (
        <div className="flex flex-col gap-0.5">
          <span className="font-medium">{row.original.rol.nombre}</span>
          {row.original.sistema && (
            <span className="text-xs text-muted-foreground">
              {row.original.sistema}
            </span>
          )}
        </div>
      ),
    }),
    column.display({
      id: 'cargo',
      header: t('movilidad:roles.columns.post'),
      enableSorting: false,
      meta: { className: 'min-w-48' },
      cell: ({ row }) => (
        <div className="flex flex-col gap-0.5 text-xs">
          <span>
            {[row.original.denominacion, row.original.dependenciaCodigo]
              .filter(Boolean)
              .join(' · ') || t('movilidad:roles.everyone')}
          </span>
          {row.original.observaciones && (
            <span className="text-muted-foreground">
              {row.original.observaciones}
            </span>
          )}
          {row.original.registradoPor && (
            <span className="text-muted-foreground">
              {row.original.registradoPor}
            </span>
          )}
        </div>
      ),
    }),
    column.accessor((item) => item.vigenteDesde, {
      id: 'desde',
      header: t('movilidad:roles.columns.since'),
      enableSorting: true,
      meta: { className: 'whitespace-nowrap text-muted-foreground' },
      cell: ({ row }) => (
        <div className="flex flex-col items-start gap-0.5">
          <Periodo
            desde={row.original.vigenteDesde}
            hasta={row.original.vigenteHasta}
          />
          <Badge variant={row.original.vigente ? 'default' : 'secondary'}>
            {row.original.vigente
              ? t('movilidad:roles.active')
              : t('movilidad:roles.finished')}
          </Badge>
        </div>
      ),
    }),
    column.display({
      id: 'personas',
      header: t('movilidad:roles.columns.people'),
      enableSorting: false,
      meta: { className: 'w-24 whitespace-nowrap text-right tabular-nums' },
      cell: ({ row }) => (
        <span className="text-xs text-muted-foreground">
          {t('movilidad:roles.people', { count: row.original.personas })}
        </span>
      ),
    }),
    column.display({
      id: 'actions',
      header: '',
      enableSorting: false,
      meta: { className: 'w-36 whitespace-nowrap' },
      cell: ({ row }) =>
        row.original.vigente && !row.original.vigenteHasta ? (
          <WithPermissions permissions={[{ role: ['update'] }]}>
            <div className="relative z-10 flex gap-1">
              <MoveRuleButton regla={row.original} />
              <CloseRuleButton id={row.original.id} />
            </div>
          </WithPermissions>
        ) : null,
    }),
  ]);
};

/** Ends a rule today, from the table */
const CloseRuleButton = (props: { id: string }) => {
  const { t } = useTranslation(['movilidad']);
  const queryClient = useQueryClient();
  const cerrar = useMutation(
    orpc.reglaRol.cerrar.mutationOptions({
      onSuccess: async () => {
        await queryClient.invalidateQueries({
          queryKey: orpc.reglaRol.key(),
        });
        toast.success(t('movilidad:roles.closed'));
      },
      onError: (error) =>
        toast.error(
          error instanceof ORPCError && error.message
            ? error.message
            : t('movilidad:roles.error')
        ),
    })
  );
  return (
    <Button
      size="xs"
      variant="secondary"
      loading={cerrar.isPending}
      onClick={() => cerrar.mutate({ id: props.id, hasta: hoyIso() })}
    >
      {t('movilidad:roles.close')}
    </Button>
  );
};

/** Moves the role to another post: closes this rule and opens the next one */
const MoveRuleButton = (props: { regla: Regla }) => {
  const { t } = useTranslation(['movilidad']);
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const opciones = useQuery(orpc.reglaRol.opciones.queryOptions());
  const mover = useMutation(
    orpc.reglaRol.cerrar.mutationOptions({
      onSuccess: async () => {
        setOpen(false);
        await queryClient.invalidateQueries({
          queryKey: orpc.reglaRol.key(),
        });
        toast.success(t('movilidad:roles.closed'));
      },
      onError: (error) =>
        toast.error(
          error instanceof ORPCError && error.message
            ? error.message
            : t('movilidad:roles.error')
        ),
    })
  );
  return (
    <>
      <Button size="xs" variant="secondary" onClick={() => setOpen(true)}>
        {t('movilidad:roles.moveShort')}
      </Button>
      <ResponsiveDrawer open={open} onOpenChange={setOpen}>
        <ResponsiveDrawerContent className="sm:max-w-md">
          <ResponsiveDrawerHeader>
            <ResponsiveDrawerTitle>
              {t('movilidad:roles.move')}
            </ResponsiveDrawerTitle>
            <ResponsiveDrawerDescription>
              {t('movilidad:roles.moveHelp')}
            </ResponsiveDrawerDescription>
          </ResponsiveDrawerHeader>
          <div className="px-4 pb-4 sm:px-6">
            <MoverRegla
              opciones={opciones.data}
              loading={mover.isPending}
              onMove={(a, observaciones) =>
                mover.mutate({
                  id: props.regla.id,
                  hasta: hoyIso(),
                  observaciones,
                  a,
                })
              }
            />
          </div>
        </ResponsiveDrawerContent>
      </ResponsiveDrawer>
    </>
  );
};

type Opciones = {
  roles: { id: string; nombre: string; sistema: string | null }[];
  denominaciones: string[];
  dependencias: { codigo: string; nombre: string }[];
};

type Criterio = { denominacion: string; dependenciaCodigo: string };
const vacio: Criterio = { denominacion: '', dependenciaCodigo: '' };

/** Post name and/or dependency the rule asks for */
const CriterioFields = (props: {
  opciones?: Opciones;
  value: Criterio;
  onChange: (value: Criterio) => void;
}) => {
  const { t } = useTranslation(['movilidad']);
  return (
    <>
      <Field
        label={t('movilidad:roles.post')}
        help={t('movilidad:roles.postHelp')}
      >
        <NativeSelect
          value={props.value.denominacion}
          onChange={(e) =>
            props.onChange({ ...props.value, denominacion: e.target.value })
          }
        >
          <option value="">{t('movilidad:roles.anyPost')}</option>
          {props.opciones?.denominaciones.map((d) => (
            <option key={d} value={d}>
              {d}
            </option>
          ))}
        </NativeSelect>
      </Field>
      <Field label={t('movilidad:roles.dependency')}>
        <NativeSelect
          value={props.value.dependenciaCodigo}
          onChange={(e) =>
            props.onChange({
              ...props.value,
              dependenciaCodigo: e.target.value,
            })
          }
        >
          <option value="">{t('movilidad:roles.anyDependency')}</option>
          {props.opciones?.dependencias.map((d) => (
            <option key={d.codigo} value={d.codigo}>
              {d.codigo} · {d.nombre}
            </option>
          ))}
        </NativeSelect>
      </Field>
    </>
  );
};

const MoverRegla = (props: {
  opciones?: Opciones;
  loading: boolean;
  onMove: (a: Criterio, observaciones: string | null) => void;
}) => {
  const { t } = useTranslation(['movilidad']);
  const [a, setA] = useState(vacio);
  const [observaciones, setObservaciones] = useState('');
  return (
    <div className="grid gap-3 rounded-md border p-3 sm:grid-cols-2">
      <CriterioFields opciones={props.opciones} value={a} onChange={setA} />
      <Field label={t('movilidad:roles.notes')}>
        <Input
          size="sm"
          value={observaciones}
          onChange={(e) => setObservaciones(e.target.value)}
        />
      </Field>
      <div className="flex items-end sm:col-span-2">
        <Button
          size="sm"
          disabled={!a.denominacion && !a.dependenciaCodigo}
          loading={props.loading}
          onClick={() => props.onMove(a, observaciones || null)}
        >
          {t('movilidad:roles.move')}
        </Button>
      </div>
    </div>
  );
};

const NuevaRegla = (props: {
  opciones?: Opciones;
  onSaved: () => Promise<unknown>;
  onError: (error: Error) => void;
}) => {
  const { t } = useTranslation(['movilidad']);
  const [roleId, setRoleId] = useState('');
  const [criterio, setCriterio] = useState(vacio);
  const [desde, setDesde] = useState(hoyIso);
  const [observaciones, setObservaciones] = useState('');
  const crear = useMutation(
    orpc.reglaRol.crear.mutationOptions({
      onSuccess: async () => {
        await props.onSaved();
        toast.success(t('movilidad:roles.created'));
        setRoleId('');
        setCriterio(vacio);
        setObservaciones('');
      },
      onError: props.onError,
    })
  );
  return (
    <Card>
      <CardHeader>
        <CardTitle>{t('movilidad:roles.new')}</CardTitle>
      </CardHeader>
      <CardContent className="grid gap-3 sm:grid-cols-2">
        <Field label={t('movilidad:roles.role')}>
          <NativeSelect
            value={roleId}
            onChange={(e) => setRoleId(e.target.value)}
          >
            <option value="">{t('movilidad:roles.chooseRole')}</option>
            {props.opciones?.roles.map((r) => (
              <option key={r.id} value={r.id}>
                {r.nombre}
                {r.sistema ? ` (${r.sistema})` : ''}
              </option>
            ))}
          </NativeSelect>
        </Field>
        <Field label={t('movilidad:common.from')}>
          <Input
            type="date"
            size="sm"
            value={desde}
            onChange={(e) => setDesde(e.target.value)}
          />
        </Field>
        <CriterioFields
          opciones={props.opciones}
          value={criterio}
          onChange={setCriterio}
        />
        <Field label={t('movilidad:roles.notes')}>
          <Input
            size="sm"
            value={observaciones}
            onChange={(e) => setObservaciones(e.target.value)}
          />
        </Field>
        <div className="flex items-end">
          <Button
            disabled={!roleId || !desde}
            loading={crear.isPending}
            onClick={() =>
              crear.mutate({
                roleId,
                criterio,
                desde,
                observaciones: observaciones || null,
              })
            }
          >
            {t('movilidad:common.save')}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
};
