import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Link, useRouter } from '@tanstack/react-router';
import type { TFunction } from 'i18next';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';

import { orpc } from '@/lib/orpc/client';
import { PAGE_SIZE, parseSortParam, toSortParam } from '@/lib/pagination';

import { Badge } from '@/components/ui/badge';
import { pagedColumns, PagedTable } from '@/components/ui/paged-table';
import { SearchInput } from '@/components/ui/search-input';

import {
  FechaInput,
  hoyIso,
  NativeSelect,
  Periodo,
} from '@/features/movilidad/manager/ui';
import { PersonaSortKey, personaSortKeys } from '@/features/movilidad/schema';
import {
  PageLayout,
  PageLayoutContent,
  PageLayoutTopBar,
  PageLayoutTopBarTitle,
} from '@/layout/manager/page-layout';
import type { Outputs } from '@/server/router';

export type PersonalSearch = {
  busqueda?: string;
  dependenciaId?: string;
  fecha?: string;
  todos?: boolean;
  page?: number;
  size?: number;
  /** "nombre" ascending, "-nombre" descending */
  sort?: string;
};

type Persona = Outputs['movilidad']['personasPagina']['items'][number];

/** People with their posts on a date, a page at a time; search by name or C.I. */
export const PageMovilidadPersonal = (props: { search: PersonalSearch }) => {
  const { t } = useTranslation(['movilidad']);
  const router = useRouter();
  const { search } = props;
  const fecha = search.fecha ?? hoyIso();
  // Any change of filter or sort goes back to the first page
  const set = (patch: Partial<PersonalSearch>) =>
    router.navigate({
      to: '.',
      search: (prev: PersonalSearch) => ({
        ...prev,
        page: undefined,
        ...patch,
      }),
      replace: true,
    });

  const opciones = useQuery(orpc.movilidad.opciones.queryOptions());
  const sorting = parseSortParam(search.sort, personaSortKeys);

  // One page at a time, searched, filtered and sorted by the server
  const personas = useQuery(
    orpc.movilidad.personasPagina.queryOptions({
      input: {
        busqueda: search.busqueda || undefined,
        dependenciaId: search.dependenciaId,
        fecha,
        soloVigentes: !search.todos,
        page: search.page ?? 1,
        pageSize: search.size ?? PAGE_SIZE,
        sortBy: sorting[0]?.id as PersonaSortKey | undefined,
        sortDesc: sorting[0]?.desc,
      },
      placeholderData: keepPreviousData,
    })
  );

  // Stable columns: TanStack Table rebuilds its models when they change
  const columns = useMemo(() => personalColumns(t, fecha), [t, fecha]);

  return (
    <PageLayout>
      <PageLayoutTopBar>
        <PageLayoutTopBarTitle>
          {t('movilidad:personal.title')}
        </PageLayoutTopBarTitle>
      </PageLayoutTopBar>
      <PageLayoutContent className="flex flex-col gap-3 pb-20">
        {/* Search and filters right above the table they act on */}
        <div className="flex flex-wrap items-center gap-2">
          <SearchInput
            size="sm"
            className="w-full sm:w-72"
            placeholder={t('movilidad:common.search')}
            value={search.busqueda ?? ''}
            onChange={(value) => set({ busqueda: value || undefined })}
            // While the next results arrive (the table keeps the last ones)
            loading={personas.isPlaceholderData}
          />
          <FechaInput
            value={fecha}
            onChange={(value) => set({ fecha: value })}
          />
          <NativeSelect
            className="max-w-2xs"
            aria-label={t('movilidad:common.dependency')}
            value={search.dependenciaId ?? ''}
            onChange={(event) =>
              set({ dependenciaId: event.target.value || undefined })
            }
          >
            <option value="">{t('movilidad:common.allDependencies')}</option>
            {opciones.data?.dependencias.map((d) => (
              <option key={d.id} value={d.id}>
                {d.nombre}
              </option>
            ))}
          </NativeSelect>
          <label className="flex items-center gap-2 text-sm text-muted-foreground">
            <input
              type="checkbox"
              checked={!!search.todos}
              onChange={(event) =>
                set({ todos: event.target.checked || undefined })
              }
            />
            {t('movilidad:personal.includeWithout')}
          </label>
        </div>
        <PagedTable
          query={personas}
          columns={columns}
          page={search.page ?? 1}
          pageSize={search.size ?? PAGE_SIZE}
          sorting={sorting}
          onSortingChange={(next) => set({ sort: toSortParam(next) })}
          onPageChange={(page) =>
            router.navigate({
              to: '.',
              search: (prev: PersonalSearch) => ({
                ...prev,
                page: page > 1 ? page : undefined,
              }),
              replace: true,
            })
          }
          onPageSizeChange={(size) =>
            set({ size: size === PAGE_SIZE ? undefined : size })
          }
          searchTerm={search.busqueda}
          onClearSearch={() => set({ busqueda: undefined })}
          filtered={
            !!search.dependenciaId || fecha !== hoyIso() || !!search.todos
          }
        />
      </PageLayoutContent>
    </PageLayout>
  );
};

/** Columns of the staff list: name and C.I. sort in the server */
const personalColumns = (
  t: TFunction<readonly ['movilidad']>,
  fecha: string
) => {
  const column = pagedColumns<Persona>();
  return column.columns([
    column.accessor((item) => item.nombre, {
      id: 'nombre',
      header: t('movilidad:personal.columns.name'),
      meta: { className: 'min-w-48' },
      enableSorting: true,
      // The link covers the whole row
      cell: ({ row }) => (
        <Link
          to="/manager/movilidad/personal/$id"
          params={{ id: row.original.id }}
          search={{ fecha }}
          className="font-medium"
        >
          {row.original.nombre}
          <span className="absolute inset-0" />
        </Link>
      ),
    }),
    column.accessor((item) => item.ci, {
      id: 'ci',
      header: t('movilidad:personal.columns.document'),
      meta: {
        className: 'whitespace-nowrap text-muted-foreground tabular-nums',
      },
      cell: ({ row }) =>
        [row.original.ci, row.original.complemento].filter(Boolean).join(' '),
    }),
    column.display({
      id: 'correo',
      header: t('movilidad:personal.columns.email'),
      enableSorting: false,
      meta: { className: 'text-muted-foreground' },
      cell: ({ row }) => row.original.correo ?? '—',
    }),
    column.display({
      id: 'puestos',
      header: t('movilidad:personal.columns.posts'),
      enableSorting: false,
      meta: { className: 'min-w-64' },
      cell: ({ row }) => (
        <div className="flex flex-col gap-0.5 text-xs">
          {row.original.asignaciones.length === 0 && (
            <span className="text-muted-foreground">
              {t('movilidad:personal.noPost')}
            </span>
          )}
          {row.original.asignaciones.map((a) => (
            <span key={a.id}>
              <span className="font-medium">{a.puesto.denominacion}</span>
              {' · '}
              {a.puesto.dependencia.sigla ?? a.puesto.dependencia.nombre}
              {a.tipo !== 'TITULAR' && (
                <Badge variant="secondary" className="ms-1 text-xs">
                  {t(`movilidad:tipo.${a.tipo}`)}
                </Badge>
              )}
              {a.puesto.esJefatura && (
                <Badge className="ms-1 text-xs">
                  {t('movilidad:common.head')}
                </Badge>
              )}
              {a.hasta && (
                <span className="ms-1 text-muted-foreground">
                  (<Periodo desde={a.desde} hasta={a.hasta} />)
                </span>
              )}
            </span>
          ))}
        </div>
      ),
    }),
  ]);
};
