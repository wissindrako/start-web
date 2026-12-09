import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useRouter } from '@tanstack/react-router';
import { lazy, Suspense, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';

import { orpc } from '@/lib/orpc/client';
import { cn } from '@/lib/tailwind/utils';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';

import { WithPermissions } from '@/features/auth/with-permission';
import {
  Estado,
  FechaInput,
  hoyIso,
  NativeSelect,
} from '@/features/movilidad/manager/ui';
import {
  NIVELES_JERARQUICOS,
  type NivelJerarquico,
} from '@/features/organizacion/schema';
import {
  PageLayout,
  PageLayoutContent,
  PageLayoutTopBar,
  PageLayoutTopBarTitle,
} from '@/layout/manager/page-layout';

import { nivelesEfectivos, type Nodo } from './organigrama-layout';

const OrganigramaGrafico = lazy(() => import('./organigrama-grafico'));

export type Vista = 'lista' | 'organigrama';

/**
 * The organic structure (SOA) on a date (today by default): each dependency
 * with who exercises its head, and its people, posts and vacancies. Choosing
 * another date answers "how was it then".
 */
export const PageOrganizacionEstructura = (props: {
  fecha?: string;
  vista?: Vista;
  puestos?: string;
}) => {
  const { t } = useTranslation(['organizacion']);
  const router = useRouter();
  const fecha = props.fecha ?? hoyIso();
  const vista = props.vista ?? 'lista';
  const query = useQuery(
    orpc.organizacion.organigrama.queryOptions({ input: { fecha } })
  );

  const nodos = useMemo(() => query.data ?? [], [query.data]);
  const niveles = useMemo(() => nivelesEfectivos(nodos), [nodos]);
  const ids = new Set(nodos.map((n) => n.id));
  // Roots: no parent, or a parent not in force on that date
  const raices = nodos.filter((n) => !n.padreId || !ids.has(n.padreId));

  return (
    <PageLayout>
      <PageLayoutTopBar>
        <PageLayoutTopBarTitle>
          {t('organizacion:organigrama.title')}
        </PageLayoutTopBarTitle>
        <FechaInput
          value={fecha}
          onChange={(value) =>
            router.navigate({
              to: '.',
              search: (prev) => ({ ...prev, fecha: value }),
              replace: true,
            })
          }
        />
      </PageLayoutTopBar>
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 pt-3">
        <p className="text-sm text-muted-foreground">
          {t('organizacion:organigrama.help')}
        </p>
        <div
          className="inline-flex gap-1"
          role="group"
          aria-label={t('organizacion:organigrama.view')}
        >
          {(['lista', 'organigrama'] as const).map((v) => (
            <Button
              key={v}
              size="sm"
              variant={vista === v ? 'default' : 'secondary'}
              aria-pressed={vista === v}
              onClick={() =>
                router.navigate({
                  to: '.',
                  search: (prev) => ({ ...prev, vista: v }),
                  replace: true,
                })
              }
            >
              {t(`organizacion:organigrama.vista.${v}`)}
            </Button>
          ))}
        </div>
      </div>
      {vista === 'organigrama' ? (
        <div className="m-4 h-[calc(100dvh-10rem)] min-h-96 overflow-hidden rounded-md border">
          <Estado loading={query.isPending} error={query.isError} />
          {!query.isPending && (
            <Suspense fallback={<Estado loading={true} error={false} />}>
              <OrganigramaGrafico
                nodos={nodos}
                fecha={fecha}
                puestosId={props.puestos}
                onClosePosts={() =>
                  router.navigate({
                    to: '.',
                    search: (prev) => ({ ...prev, puestos: undefined }),
                    replace: true,
                  })
                }
              />
            </Suspense>
          )}
        </div>
      ) : (
        <PageLayoutContent containerClassName="py-4">
          <Estado loading={query.isPending} error={query.isError} />
          <ul className="flex flex-col gap-2">
            {raices.map((raiz) => (
              <Rama
                key={raiz.id}
                nodo={raiz}
                nodos={nodos}
                niveles={niveles}
                fecha={fecha}
              />
            ))}
          </ul>
        </PageLayoutContent>
      )}
    </PageLayout>
  );
};

/** One dependency and, nested under it, the ones that depend on it */
const Rama = (props: {
  nodo: Nodo;
  nodos: Nodo[];
  niveles: Map<string, string | null>;
  fecha: string;
}) => {
  const { t } = useTranslation(['organizacion']);
  const { nodo, fecha } = props;
  const hijas = props.nodos.filter((n) => n.padreId === nodo.id);
  const nivelJerarquico = props.niveles.get(nodo.id) ?? null;
  return (
    <li>
      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 rounded-md border bg-card px-3 py-2 text-sm">
        <span className="font-medium">{nodo.nombre}</span>
        {nodo.sigla && (
          <span className="text-muted-foreground">({nodo.sigla})</span>
        )}
        <Badge variant="secondary">
          {t(`organizacion:nivel.${nodo.nivel}`)}
        </Badge>
        {nivelJerarquico && (
          <Badge
            variant="secondary"
            title={
              nodo.nivelJerarquico
                ? t('organizacion:organigrama.hierarchicalLevel')
                : t('organizacion:organigrama.inherited')
            }
            className={cn(
              'border border-border bg-transparent',
              !nodo.nivelJerarquico && 'italic'
            )}
          >
            {t(`organizacion:nivelJerarquico.${nivelJerarquico}`)}
          </Badge>
        )}
        <WithPermissions permissions={[{ organizacion: ['update'] }]}>
          <NivelSelect nodo={nodo} />
        </WithPermissions>
        <span className="basis-full text-xs">
          {nodo.jefe ? (
            <Link
              to="/manager/movilidad/personal/$id"
              params={{ id: nodo.jefe.id }}
              search={{ fecha }}
              className="underline"
            >
              {nodo.jefe.nombre}
            </Link>
          ) : (
            <span className="font-medium text-warning-600">
              {t('organizacion:common.headless')}
            </span>
          )}
          {nodo.jefe && nodo.jefe.tipo !== 'TITULAR' && (
            <> · {t(`organizacion:tipo.${nodo.jefe.tipo}`)}</>
          )}
          {nodo.jefe?.porDelegacion && (
            <> · {t('organizacion:common.byDelegation')}</>
          )}
        </span>
        <span className="text-xs text-muted-foreground">
          {nodo.personas} {t('organizacion:common.people')} · {nodo.puestos}{' '}
          {t('organizacion:common.posts')}
          {nodo.vacantes > 0 &&
            ` · ${nodo.vacantes} ${t('organizacion:common.vacancies')}`}
          {' · '}
          <Link
            to="/manager/organizacion/estructura"
            search={{ vista: 'organigrama', fecha, puestos: nodo.id }}
            className="underline"
          >
            {t('organizacion:organigrama.seePosts')}
          </Link>
        </span>
      </div>
      {hijas.length > 0 && (
        <ul className="ms-5 mt-2 flex flex-col gap-2 border-s ps-3">
          {hijas.map((hija) => (
            <Rama
              key={hija.id}
              nodo={hija}
              nodos={props.nodos}
              niveles={props.niveles}
              fecha={fecha}
            />
          ))}
        </ul>
      )}
    </li>
  );
};

/** Sets the hierarchical level of a dependency; empty = inherits its parent's */
const NivelSelect = (props: { nodo: Nodo }) => {
  const { t } = useTranslation(['organizacion']);
  const queryClient = useQueryClient();
  const guardar = useMutation(
    orpc.organizacion.nivelJerarquico.mutationOptions({
      onSuccess: async () => {
        await queryClient.invalidateQueries({
          queryKey: orpc.organizacion.key(),
        });
        toast.success(t('organizacion:organigrama.levelSaved'));
      },
      onError: () => toast.error(t('organizacion:organigrama.levelError')),
    })
  );
  return (
    <NativeSelect
      className="ms-auto h-7 text-xs"
      aria-label={`${t('organizacion:organigrama.hierarchicalLevel')} · ${props.nodo.nombre}`}
      value={props.nodo.nivelJerarquico ?? ''}
      disabled={guardar.isPending}
      onChange={(event) =>
        guardar.mutate({
          id: props.nodo.id,
          nivelJerarquico: (event.target.value ||
            null) as NivelJerarquico | null,
        })
      }
    >
      <option value="">{t('organizacion:organigrama.inherits')}</option>
      {NIVELES_JERARQUICOS.map((nivel) => (
        <option key={nivel} value={nivel}>
          {t(`organizacion:nivelJerarquico.${nivel}`)}
        </option>
      ))}
    </NativeSelect>
  );
};
