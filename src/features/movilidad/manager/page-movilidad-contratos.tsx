import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { Link, useRouter } from '@tanstack/react-router';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';

import { orpc } from '@/lib/orpc/client';
import { PAGE_SIZE, parseSortParam, toSortParam } from '@/lib/pagination';
import { useMyPermissions } from '@/hooks/use-my-permissions';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ConfirmResponsiveDrawer } from '@/components/ui/confirm-responsive-drawer';
import { pagedColumns, PagedTable } from '@/components/ui/paged-table';
import { SearchInput } from '@/components/ui/search-input';

import {
  type Contrato,
  FormContratos,
} from '@/features/movilidad/manager/form-contratos';
import { fmt, NativeSelect, Periodo } from '@/features/movilidad/manager/ui';
import {
  ContratoEstado,
  contratoEstados,
  ContratoSortKey,
  contratoSortKeys,
  ContratosSearch,
  POR_VENCER_DIAS,
} from '@/features/movilidad/schema';
import {
  PageLayout,
  PageLayoutContent,
  PageLayoutTopBar,
  PageLayoutTopBarTitle,
} from '@/layout/manager/page-layout';

/**
 * Who ended a contract, or is about to, without another one: they are marked
 * (across pages) to register their next contract, or that they do not go on
 */
export const PageMovilidadContratos = (props: { search: ContratosSearch }) => {
  const { t } = useTranslation(['movilidad']);
  const router = useRouter();
  const queryClient = useQueryClient();
  const { checkPermission } = useMyPermissions();
  const canUpdate = checkPermission({ movilidad: ['update'] });
  const { search } = props;
  const [marked, setMarked] = useState<ReadonlyMap<string, Contrato>>(
    () => new Map()
  );
  const [adding, setAdding] = useState(false);

  // Any change of filter or sort goes back to the first page
  const set = (patch: Partial<ContratosSearch>) =>
    router.navigate({
      to: '.',
      search: (prev: ContratosSearch) => ({
        ...prev,
        page: undefined,
        ...patch,
      }),
      replace: true,
    });

  const opciones = useQuery(orpc.movilidad.opciones.queryOptions());
  const sorting = parseSortParam(search.sort, contratoSortKeys);
  const contratos = useQuery(
    orpc.movilidad.contratosPagina.queryOptions({
      input: {
        busqueda: search.busqueda || undefined,
        dependenciaId: search.dependenciaId,
        estado: search.estado,
        page: search.page ?? 1,
        pageSize: search.size ?? PAGE_SIZE,
        sortBy: sorting[0]?.id as ContratoSortKey | undefined,
        sortDesc: sorting[0]?.desc,
      },
      placeholderData: keepPreviousData,
    })
  );

  const concluir = useMutation(
    orpc.movilidad.concluirContratos.mutationOptions({
      onSuccess: async () => {
        setMarked(new Map());
        await queryClient.invalidateQueries({ queryKey: orpc.movilidad.key() });
        toast.success(t('movilidad:contratos.concluded'));
      },
      onError: (error) => toast.error(error.message),
    })
  );

  const columns = useMemo(() => {
    const column = pagedColumns<Contrato>();
    return column.columns([
      ...(canUpdate
        ? [
            column.display({
              id: 'marca',
              header: '',
              enableSorting: false,
              meta: { className: 'w-10' },
              cell: ({ row }) => (
                // Above the link that covers the row
                <label className="relative z-10 -m-2 flex p-2">
                  <input
                    type="checkbox"
                    aria-label={t('movilidad:contratos.select', {
                      name: row.original.nombre,
                    })}
                    checked={marked.has(row.original.id)}
                    onChange={(event) => {
                      const next = new Map(marked);
                      if (event.target.checked) {
                        next.set(row.original.id, row.original);
                      } else next.delete(row.original.id);
                      setMarked(next);
                    }}
                  />
                </label>
              ),
            }),
          ]
        : []),
      column.accessor((item) => item.nombre, {
        id: 'nombre',
        header: t('movilidad:contratos.columns.person'),
        meta: { className: 'min-w-48' },
        enableSorting: true,
        cell: ({ row }) => (
          <Link
            to="/manager/movilidad/personal/$id"
            params={{ id: row.original.id }}
            className="font-medium"
          >
            {row.original.nombre}
            <span className="absolute inset-0" />
          </Link>
        ),
      }),
      column.display({
        id: 'contrato',
        header: t('movilidad:contratos.columns.contract'),
        enableSorting: false,
        meta: { className: 'whitespace-nowrap tabular-nums' },
        cell: ({ row }) => (
          <div className="flex flex-col text-sm">
            <span>{row.original.numero ?? row.original.codigo}</span>
            <span className="text-xs text-muted-foreground">
              <Periodo desde={row.original.desde} hasta={row.original.hasta} />
            </span>
          </div>
        ),
      }),
      column.display({
        id: 'cargo',
        header: t('movilidad:contratos.columns.post'),
        enableSorting: false,
        meta: { className: 'min-w-64' },
        cell: ({ row }) => (
          <div className="flex flex-col text-sm">
            <span>{row.original.denominacion}</span>
            <span className="text-xs text-muted-foreground">
              {row.original.dependencia.nombre}
            </span>
          </div>
        ),
      }),
      column.accessor((item) => item.hasta, {
        id: 'hasta',
        header: t('movilidad:contratos.columns.ends'),
        enableSorting: true,
        meta: { className: 'whitespace-nowrap tabular-nums' },
        cell: ({ row }) => fmt(row.original.hasta),
      }),
      column.display({
        id: 'estado',
        header: t('movilidad:contratos.columns.status'),
        enableSorting: false,
        cell: ({ row }) => (
          <div className="flex flex-col items-start gap-0.5">
            <Badge
              variant={
                row.original.estado === 'TERMINADO' ? 'negative' : 'warning'
              }
            >
              {t(`movilidad:contratos.estado.${row.original.estado}`)}
            </Badge>
            {row.original.accesoHasta && (
              <span className="text-xs text-muted-foreground">
                {t('movilidad:contratos.accessUntil', {
                  date: fmt(row.original.accesoHasta),
                })}
              </span>
            )}
          </div>
        ),
      }),
    ]);
  }, [t, marked, canUpdate]);

  const selected = [...marked.values()];
  // How a contract in force ends is registered as a movement, in the person's file
  const allEnded = selected.every((item) => item.estado === 'TERMINADO');

  return (
    <PageLayout>
      <PageLayoutTopBar>
        <PageLayoutTopBarTitle>
          {t('movilidad:contratos.title')}
        </PageLayoutTopBarTitle>
      </PageLayoutTopBar>
      <PageLayoutContent className="pb-20">
        <div className="flex flex-col gap-3">
          <p className="text-sm text-muted-foreground">
            {t('movilidad:contratos.help', { days: POR_VENCER_DIAS })}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <SearchInput
              size="sm"
              className="w-full sm:w-72"
              placeholder={t('movilidad:common.search')}
              value={search.busqueda ?? ''}
              onChange={(value) => set({ busqueda: value || undefined })}
              loading={contratos.isPlaceholderData}
            />
            <NativeSelect
              aria-label={t('movilidad:contratos.columns.status')}
              value={search.estado ?? ''}
              onChange={(event) =>
                set({
                  estado: (event.target.value || undefined) as
                    | ContratoEstado
                    | undefined,
                })
              }
            >
              <option value="">{t('movilidad:contratos.anyState')}</option>
              {contratoEstados.map((estado) => (
                <option key={estado} value={estado}>
                  {t(`movilidad:contratos.estado.${estado}`)}
                </option>
              ))}
            </NativeSelect>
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
          </div>
          {!!selected.length && (
            <div className="flex flex-wrap items-center gap-2 rounded-md border bg-muted/50 p-2">
              <span className="text-sm font-medium">
                {t('movilidad:contratos.selected', { count: selected.length })}
              </span>
              <Button size="sm" onClick={() => setAdding(true)}>
                {t('movilidad:contratos.new')}
              </Button>
              <ConfirmResponsiveDrawer
                title={t('movilidad:contratos.concludeTitle')}
                description={t('movilidad:contratos.concludeHelp', {
                  count: selected.length,
                })}
                confirmText={t('movilidad:contratos.conclude')}
                confirmVariant="destructive"
                onConfirm={() =>
                  concluir
                    .mutateAsync({
                      personaIds: selected.map((item) => item.id),
                    })
                    // Its message is already on the screen
                    .catch(() => undefined)
                }
              >
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={!allEnded}
                  onClick={() => undefined}
                >
                  {t('movilidad:contratos.conclude')}
                </Button>
              </ConfirmResponsiveDrawer>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setMarked(new Map())}
              >
                {t('movilidad:contratos.clear')}
              </Button>
              {!allEnded && (
                <span className="text-xs text-muted-foreground">
                  {t('movilidad:contratos.onlyEnded')}
                </span>
              )}
            </div>
          )}
          <PagedTable
            query={contratos}
            columns={columns}
            page={search.page ?? 1}
            pageSize={search.size ?? PAGE_SIZE}
            sorting={sorting}
            onSortingChange={(next) => set({ sort: toSortParam(next) })}
            onPageChange={(page) =>
              router.navigate({
                to: '.',
                search: (prev: ContratosSearch) => ({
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
            filtered={!!search.dependenciaId || !!search.estado}
          />
          {adding && (
            <FormContratos
              personas={selected}
              dependencias={opciones.data?.dependencias ?? []}
              onClose={() => setAdding(false)}
              onSaved={() => {
                setAdding(false);
                setMarked(new Map());
              }}
            />
          )}
        </div>
      </PageLayoutContent>
    </PageLayout>
  );
};
