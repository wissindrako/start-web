import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Link, useRouter } from '@tanstack/react-router';
import type { TFunction } from 'i18next';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';

import { orpc } from '@/lib/orpc/client';
import { PAGE_SIZE, parseSortParam, toSortParam } from '@/lib/pagination';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { pagedColumns, PagedTable } from '@/components/ui/paged-table';
import { SearchInput } from '@/components/ui/search-input';

import { PuestosArbol } from '@/features/movilidad/manager/puestos-arbol';
import {
  FechaInput,
  hoyIso,
  NativeSelect,
  Periodo,
} from '@/features/movilidad/manager/ui';
import { PuestoSortKey, puestoSortKeys } from '@/features/movilidad/schema';
import {
  PageLayout,
  PageLayoutContent,
  PageLayoutTopBar,
  PageLayoutTopBarTitle,
} from '@/layout/manager/page-layout';
import type { Outputs } from '@/server/router';

export type PuestosSearch = {
  busqueda?: string;
  dependenciaId?: string;
  fecha?: string;
  vacantes?: boolean;
  vista?: 'lista' | 'arbol';
  page?: number;
  size?: number;
  /** "codigo" ascending, "-codigo" descending */
  sort?: string;
};

type Puesto = Outputs['movilidad']['puestosPagina']['items'][number];

/** Posts of the structure with who holds them on a date, or vacant */
export const PageMovilidadPuestos = (props: { search: PuestosSearch }) => {
  const { t } = useTranslation(['movilidad']);
  const router = useRouter();
  const { search } = props;
  const fecha = search.fecha ?? hoyIso();
  // Any change of filter or sort goes back to the first page
  const set = (patch: Partial<PuestosSearch>) =>
    router.navigate({
      to: '.',
      search: (prev: PuestosSearch) => ({
        ...prev,
        page: undefined,
        ...patch,
      }),
      replace: true,
    });

  const opciones = useQuery(orpc.movilidad.opciones.queryOptions());
  const sorting = parseSortParam(search.sort, puestoSortKeys);
  const vista = search.vista ?? 'lista';
  const setVista = (value: 'lista' | 'arbol') =>
    router.navigate({
      to: '.',
      search: (prev: PuestosSearch) => ({
        ...prev,
        vista: value === 'lista' ? undefined : value,
        page: undefined,
        // The tree is structural: the flat filters belong to the list
        ...(value === 'arbol'
          ? { busqueda: undefined, vacantes: undefined }
          : {}),
      }),
      replace: true,
    });

  // One page at a time, searched, filtered and sorted by the server
  const puestos = useQuery(
    orpc.movilidad.puestosPagina.queryOptions({
      input: {
        busqueda: search.busqueda || undefined,
        dependenciaId: search.dependenciaId,
        fecha,
        soloVacantes: !!search.vacantes,
        page: search.page ?? 1,
        pageSize: search.size ?? PAGE_SIZE,
        sortBy: sorting[0]?.id as PuestoSortKey | undefined,
        sortDesc: sorting[0]?.desc,
      },
      placeholderData: keepPreviousData,
    })
  );

  // Stable columns: TanStack Table rebuilds its models when they change
  const columns = useMemo(() => puestoColumns(t, fecha), [t, fecha]);

  return (
    <PageLayout>
      <PageLayoutTopBar
        endActions={
          <div
            className="inline-flex gap-1"
            role="group"
            aria-label={t('movilidad:puestos.view')}
          >
            {(['lista', 'arbol'] as const).map((value) => (
              <Button
                key={value}
                size="sm"
                variant={vista === value ? 'default' : 'secondary'}
                aria-pressed={vista === value}
                onClick={() => setVista(value)}
              >
                {t(`movilidad:puestos.vista.${value}`)}
              </Button>
            ))}
          </div>
        }
      >
        <PageLayoutTopBarTitle>
          {t('movilidad:puestos.title')}
        </PageLayoutTopBarTitle>
      </PageLayoutTopBar>
      {vista === 'arbol' ? (
        <PageLayoutContent className="flex flex-col gap-3 pb-20">
          <p className="text-sm text-muted-foreground">
            {t('movilidad:puestos.treeHelp')}
          </p>
          <PuestosArbol fecha={fecha} raizId={search.dependenciaId} />
        </PageLayoutContent>
      ) : (
        <PageLayoutContent className="flex flex-col gap-3 pb-20">
          {/* Search and filters right above the table they act on */}
          <div className="flex flex-wrap items-center gap-2">
            <SearchInput
              size="sm"
              className="w-full sm:w-72"
              placeholder={t('movilidad:puestos.search')}
              value={search.busqueda ?? ''}
              onChange={(value) => set({ busqueda: value || undefined })}
              // While the next results arrive (the table keeps the last ones)
              loading={puestos.isPlaceholderData}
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
                checked={!!search.vacantes}
                onChange={(event) =>
                  set({ vacantes: event.target.checked || undefined })
                }
              />
              {t('movilidad:puestos.onlyVacant')}
            </label>
          </div>
          <PagedTable
            query={puestos}
            columns={columns}
            page={search.page ?? 1}
            pageSize={search.size ?? PAGE_SIZE}
            sorting={sorting}
            onSortingChange={(next) => set({ sort: toSortParam(next) })}
            onPageChange={(page) =>
              router.navigate({
                to: '.',
                search: (prev: PuestosSearch) => ({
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
              !!search.dependenciaId || fecha !== hoyIso() || !!search.vacantes
            }
          />
        </PageLayoutContent>
      )}
    </PageLayout>
  );
};

/** Columns of the posts list: code, name and dependency sort in the server */
const puestoColumns = (t: TFunction<readonly ['movilidad']>, fecha: string) => {
  const column = pagedColumns<Puesto>();
  return column.columns([
    column.accessor((item) => item.codigo, {
      id: 'codigo',
      header: t('movilidad:puestos.columns.code'),
      enableSorting: true,
      meta: {
        className: 'w-28 whitespace-nowrap text-muted-foreground tabular-nums',
      },
    }),
    column.accessor((item) => item.denominacion, {
      id: 'denominacion',
      header: t('movilidad:puestos.columns.post'),
      enableSorting: true,
      meta: { className: 'min-w-56' },
      cell: ({ row }) => (
        <div className="flex flex-col gap-0.5">
          <span className="flex flex-wrap items-center gap-1 font-medium">
            {row.original.denominacion}
            {row.original.esJefatura && (
              <Badge className="text-xs">{t('movilidad:common.head')}</Badge>
            )}
          </span>
          <span className="text-xs text-muted-foreground">
            {row.original.vinculo}
          </span>
        </div>
      ),
    }),
    column.accessor((item) => item.dependencia.nombre, {
      id: 'dependencia',
      header: t('movilidad:puestos.columns.dependency'),
      enableSorting: true,
      meta: { className: 'text-muted-foreground' },
      cell: ({ row }) => (
        <span>
          {row.original.dependencia.sigla ?? row.original.dependencia.codigo} ·{' '}
          {row.original.dependencia.nombre}
        </span>
      ),
    }),
    column.display({
      id: 'ocupantes',
      header: t('movilidad:puestos.columns.holders'),
      enableSorting: false,
      meta: { className: 'min-w-64' },
      cell: ({ row }) =>
        row.original.ocupantes.length === 0 ? (
          <Badge variant="secondary">{t('movilidad:common.vacant')}</Badge>
        ) : (
          <div className="flex flex-col gap-0.5 text-xs">
            {row.original.ocupantes.map((o) => (
              <span key={o.personaId}>
                <Link
                  to="/manager/movilidad/personal/$id"
                  params={{ id: o.personaId }}
                  search={{ fecha }}
                  className="font-medium underline underline-offset-2"
                >
                  {o.nombre}
                </Link>
                {o.tipo !== 'TITULAR' && (
                  <span className="text-muted-foreground">
                    {' '}
                    · {t(`movilidad:tipo.${o.tipo}`)}
                  </span>
                )}
                {o.hasta && (
                  <span className="text-muted-foreground">
                    {' '}
                    (<Periodo desde={fecha} hasta={o.hasta} />)
                  </span>
                )}
              </span>
            ))}
          </div>
        ),
    }),
  ]);
};
