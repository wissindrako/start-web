import { ORPCError } from '@orpc/client';
import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { Link, useRouter } from '@tanstack/react-router';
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

import { WithPermissions } from '@/features/auth/with-permission';
import {
  Field,
  hoyIso,
  NativeSelect,
  Periodo,
} from '@/features/movilidad/manager/ui';
import {
  DelegacionSortKey,
  delegacionSortKeys,
} from '@/features/movilidad/schema';
import {
  PageLayout,
  PageLayoutContent,
  PageLayoutTopBar,
  PageLayoutTopBarTitle,
} from '@/layout/manager/page-layout';
import type { Outputs } from '@/server/router';

export type DelegacionesSearch = {
  /** Also show the delegations that already ended */
  todas?: boolean;
  page?: number;
  size?: number;
  /** "desde" ascending, "-desde" descending */
  sort?: string;
};

type Delegacion = Outputs['movilidad']['delegacionesPagina']['items'][number];

/** Who covers whose authority and for how long (vacations, trips…) */
export const PageMovilidadDelegaciones = (props: {
  search: DelegacionesSearch;
}) => {
  const { t } = useTranslation(['movilidad']);
  const router = useRouter();
  const queryClient = useQueryClient();
  const { search } = props;
  const fecha = hoyIso();
  // Any change of filter or sort goes back to the first page
  const set = (patch: Partial<DelegacionesSearch>) =>
    router.navigate({
      to: '.',
      search: (prev: DelegacionesSearch) => ({
        ...prev,
        page: undefined,
        ...patch,
      }),
      replace: true,
    });

  const sorting = parseSortParam(search.sort, delegacionSortKeys);

  // One page at a time, filtered and sorted by the server
  const delegaciones = useQuery(
    orpc.movilidad.delegacionesPagina.queryOptions({
      input: {
        fecha,
        todas: !!search.todas,
        page: search.page ?? 1,
        pageSize: search.size ?? PAGE_SIZE,
        sortBy: sorting[0]?.id as DelegacionSortKey | undefined,
        sortDesc: sorting[0]?.desc,
      },
      placeholderData: keepPreviousData,
    })
  );

  // Stable columns: TanStack Table rebuilds its models when they change
  const columns = useMemo(() => delegacionColumns(t, fecha), [t, fecha]);

  const refresh = () =>
    queryClient.invalidateQueries({ queryKey: orpc.movilidad.key() });
  const onError = (error: Error) =>
    toast.error(
      error instanceof ORPCError && error.message
        ? error.message
        : t('movilidad:delegaciones.error')
    );

  return (
    <PageLayout>
      <PageLayoutTopBar>
        <PageLayoutTopBarTitle>
          {t('movilidad:delegaciones.title')}
        </PageLayoutTopBarTitle>
      </PageLayoutTopBar>
      <PageLayoutContent className="flex flex-col gap-3 pb-20">
        <WithPermissions permissions={[{ movilidad: ['update'] }]}>
          <NuevaDelegacion onSaved={refresh} onError={onError} />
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
            {t('movilidad:delegaciones.showAll')}
          </label>
        </div>
        <PagedTable
          query={delegaciones}
          columns={columns}
          page={search.page ?? 1}
          pageSize={search.size ?? PAGE_SIZE}
          sorting={sorting}
          onSortingChange={(next) => set({ sort: toSortParam(next) })}
          onPageChange={(page) =>
            router.navigate({
              to: '.',
              search: (prev: DelegacionesSearch) => ({
                ...prev,
                page: page > 1 ? page : undefined,
              }),
              replace: true,
            })
          }
          onPageSizeChange={(size) =>
            set({ size: size === PAGE_SIZE ? undefined : size })
          }
          // With "todas" off the list is filtered to the ones in force, so an
          // empty table means none match; with it on, it means there are none
          filtered={!search.todas}
        />
      </PageLayoutContent>
    </PageLayout>
  );
};

/** Columns of the delegations list: both people and the start date sort in the server */
const delegacionColumns = (
  t: TFunction<readonly ['movilidad']>,
  fecha: string
) => {
  const column = pagedColumns<Delegacion>();
  return column.columns([
    column.accessor((item) => item.delegante.nombre, {
      id: 'delegante',
      header: t('movilidad:delegaciones.columns.delegator'),
      enableSorting: true,
      meta: { className: 'min-w-48' },
      cell: ({ row }) => (
        <Link
          to="/manager/movilidad/personal/$id"
          params={{ id: row.original.delegante.id }}
          search={{ fecha }}
          className="font-medium"
        >
          {row.original.delegante.nombre}
        </Link>
      ),
    }),
    column.accessor((item) => item.delegado.nombre, {
      id: 'delegado',
      header: t('movilidad:delegaciones.columns.delegate'),
      enableSorting: true,
      meta: { className: 'min-w-48' },
      cell: ({ row }) => (
        <Link
          to="/manager/movilidad/personal/$id"
          params={{ id: row.original.delegado.id }}
          search={{ fecha }}
        >
          {row.original.delegado.nombre}
        </Link>
      ),
    }),
    column.accessor((item) => item.desde, {
      id: 'desde',
      header: t('movilidad:delegaciones.columns.since'),
      enableSorting: true,
      meta: { className: 'whitespace-nowrap text-muted-foreground' },
      cell: ({ row }) => (
        <Periodo desde={row.original.desde} hasta={row.original.hasta} />
      ),
    }),
    column.display({
      id: 'detalle',
      header: t('movilidad:delegaciones.columns.detail'),
      enableSorting: false,
      meta: { className: 'text-xs text-muted-foreground' },
      cell: ({ row }) =>
        [row.original.motivo, row.original.documento]
          .filter(Boolean)
          .join(' · ') || '—',
    }),
    column.display({
      id: 'estado',
      header: t('movilidad:delegaciones.columns.status'),
      enableSorting: false,
      cell: ({ row }) => (
        <Badge variant={row.original.vigente ? 'default' : 'secondary'}>
          {row.original.vigente
            ? t('movilidad:delegaciones.active')
            : t('movilidad:delegaciones.finished')}
        </Badge>
      ),
    }),
    column.display({
      id: 'actions',
      header: '',
      enableSorting: false,
      meta: { className: 'w-10' },
      cell: ({ row }) =>
        row.original.vigente ? (
          <EndDelegationButton id={row.original.id} />
        ) : null,
    }),
  ]);
};

/** Ends a delegation today; each row handles its own pending state */
const EndDelegationButton = (props: { id: string }) => {
  const { t } = useTranslation(['movilidad']);
  const queryClient = useQueryClient();
  const cerrar = useMutation(
    orpc.movilidad.cerrarDelegacion.mutationOptions({
      onSuccess: async () => {
        await queryClient.invalidateQueries({
          queryKey: orpc.movilidad.key(),
        });
        toast.success(t('movilidad:delegaciones.ended'));
      },
      onError: (error) =>
        toast.error(
          error instanceof ORPCError && error.message
            ? error.message
            : t('movilidad:delegaciones.error')
        ),
    })
  );
  return (
    <WithPermissions permissions={[{ movilidad: ['update'] }]}>
      <div className="relative z-10">
        <Button
          size="xs"
          variant="secondary"
          loading={cerrar.isPending}
          onClick={() => cerrar.mutate({ id: props.id, hasta: hoyIso() })}
        >
          {t('movilidad:delegaciones.end')}
        </Button>
      </div>
    </WithPermissions>
  );
};

const NuevaDelegacion = (props: {
  onSaved: () => Promise<unknown>;
  onError: (error: Error) => void;
}) => {
  const { t } = useTranslation(['movilidad']);
  const personas = useQuery(
    orpc.movilidad.personas.queryOptions({ input: { soloVigentes: true } })
  );
  const [delegante, setDelegante] = useState('');
  const [delegado, setDelegado] = useState('');
  const [desde, setDesde] = useState(hoyIso);
  const [hasta, setHasta] = useState('');
  const [motivo, setMotivo] = useState('');
  const [documento, setDocumento] = useState('');
  const crear = useMutation(
    orpc.movilidad.crearDelegacion.mutationOptions({
      onSuccess: async () => {
        await props.onSaved();
        toast.success(t('movilidad:delegaciones.created'));
        setDelegante('');
        setDelegado('');
        setHasta('');
        setMotivo('');
        setDocumento('');
      },
      onError: props.onError,
    })
  );
  const selectPersona = (value: string, onChange: (value: string) => void) => (
    <NativeSelect
      value={value}
      onChange={(event) => onChange(event.target.value)}
    >
      <option value="">{t('movilidad:delegaciones.choosePerson')}</option>
      {personas.data?.map((p) => (
        <option key={p.id} value={p.id}>
          {p.nombre}
          {p.asignaciones[0]
            ? ` · ${p.asignaciones[0].puesto.denominacion}`
            : ''}
        </option>
      ))}
    </NativeSelect>
  );

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t('movilidad:delegaciones.new')}</CardTitle>
      </CardHeader>
      <CardContent className="grid gap-3 sm:grid-cols-2">
        <Field label={t('movilidad:delegaciones.delegator')}>
          {selectPersona(delegante, setDelegante)}
        </Field>
        <Field label={t('movilidad:delegaciones.delegate')}>
          {selectPersona(delegado, setDelegado)}
        </Field>
        <Field label={t('movilidad:common.from')}>
          <Input
            type="date"
            size="sm"
            value={desde}
            onChange={(e) => setDesde(e.target.value)}
          />
        </Field>
        <Field label={t('movilidad:common.to')}>
          <Input
            type="date"
            size="sm"
            value={hasta}
            onChange={(e) => setHasta(e.target.value)}
          />
        </Field>
        <Field label={t('movilidad:delegaciones.reason')}>
          <Input
            size="sm"
            value={motivo}
            onChange={(e) => setMotivo(e.target.value)}
          />
        </Field>
        <Field label={t('movilidad:delegaciones.document')}>
          <Input
            size="sm"
            value={documento}
            onChange={(e) => setDocumento(e.target.value)}
          />
        </Field>
        <div className="sm:col-span-2">
          <Button
            disabled={!delegante || !delegado || !desde}
            loading={crear.isPending}
            onClick={() =>
              crear.mutate({
                delegantePersonaId: delegante,
                delegadoPersonaId: delegado,
                desde,
                hasta: hasta || null,
                motivo: motivo || null,
                documento: documento || null,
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
