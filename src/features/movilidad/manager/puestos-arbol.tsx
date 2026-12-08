import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';

import { orpc } from '@/lib/orpc/client';

import { Badge } from '@/components/ui/badge';

import { Estado, fmt } from '@/features/movilidad/manager/ui';
import {
  buildTree,
  type Nodo,
} from '@/features/organizacion/manager/organigrama-layout';
import type { Outputs } from '@/server/router';

type Puesto = Outputs['movilidad']['puestos'][number];

/**
 * The posts of a dependency and of everything under it, as a tree: the view
 * behind "See posts" in the org chart. It is a structure, not a growing list,
 * so it is not paged: each dependency is folded and shows its posts.
 */
export const PuestosArbol = (props: { fecha: string; raizId?: string }) => {
  const { t } = useTranslation(['movilidad', 'organizacion']);
  const arbol = useQuery(
    orpc.organizacion.organigrama.queryOptions({
      input: { fecha: props.fecha },
    })
  );
  const puestos = useQuery(
    orpc.movilidad.puestos.queryOptions({
      input: { fecha: props.fecha, soloVacantes: false },
    })
  );

  // Posts grouped by dependency, in code order inside each one
  const porDependencia = useMemo(() => {
    const map = new Map<string, Puesto[]>();
    for (const puesto of puestos.data ?? []) {
      const list = map.get(puesto.dependencia.id) ?? [];
      list.push(puesto);
      map.set(puesto.dependencia.id, list);
    }
    for (const list of map.values()) {
      list.sort((a, b) =>
        a.codigo.localeCompare(b.codigo, 'es', { numeric: true })
      );
    }
    return map;
  }, [puestos.data]);

  const { roots, children } = useMemo(
    () => buildTree(arbol.data ?? []),
    [arbol.data]
  );

  const loading = arbol.isPending || puestos.isPending;
  const error = arbol.isError || puestos.isError;
  if (loading || error) return <Estado loading={loading} error={error} />;

  const desdeRaiz = props.raizId
    ? (arbol.data ?? []).filter((n) => n.id === props.raizId)
    : [];
  const inicio = desdeRaiz.length ? desdeRaiz : roots;
  if (!inicio.length) {
    return (
      <p className="text-sm text-muted-foreground">
        {t('movilidad:common.empty')}
      </p>
    );
  }

  return (
    <ul className="flex flex-col gap-2">
      {inicio.map((nodo) => (
        <NodoPuestos
          key={nodo.id}
          nodo={nodo}
          hijosPorNodo={children}
          porDependencia={porDependencia}
          fecha={props.fecha}
          depth={0}
        />
      ))}
    </ul>
  );
};

const NodoPuestos = (props: {
  nodo: Nodo;
  hijosPorNodo: Map<string, Nodo[]>;
  porDependencia: Map<string, Puesto[]>;
  fecha: string;
  depth: number;
}) => {
  const { t } = useTranslation(['movilidad', 'organizacion']);
  const { nodo, hijosPorNodo, porDependencia, fecha, depth } = props;
  const hijos = hijosPorNodo.get(nodo.id) ?? [];
  const posts = porDependencia.get(nodo.id) ?? [];

  return (
    <li>
      <details open={depth < 2} className="rounded-md border bg-card">
        <summary className="flex cursor-pointer flex-wrap items-center gap-x-2 gap-y-1 px-3 py-2 text-sm">
          <span className="font-medium">{nodo.nombre}</span>
          {nodo.sigla && (
            <span className="text-muted-foreground">({nodo.sigla})</span>
          )}
          <Badge variant="secondary" className="text-2xs">
            {t(`organizacion:nivel.${nodo.nivel}`)}
          </Badge>
          <span className="ms-auto text-xs text-muted-foreground">
            {posts.length} {t('organizacion:common.posts')} · {nodo.personas}{' '}
            {t('organizacion:common.people')}
            {nodo.vacantes > 0 && (
              <>
                {' · '}
                <span className="text-warning-700 dark:text-warning-400">
                  {nodo.vacantes} {t('organizacion:common.vacancies')}
                </span>
              </>
            )}
          </span>
        </summary>
        <div className="flex flex-col gap-2 border-t px-3 py-2">
          {posts.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              {t('movilidad:puestos.noPosts')}
            </p>
          ) : (
            <ul className="flex flex-col gap-1">
              {posts.map((puesto) => (
                <PuestoFila key={puesto.id} puesto={puesto} fecha={fecha} />
              ))}
            </ul>
          )}
          {hijos.length > 0 && (
            <ul className="ms-4 flex flex-col gap-2 border-s ps-3">
              {hijos.map((hijo) => (
                <NodoPuestos
                  key={hijo.id}
                  nodo={hijo}
                  hijosPorNodo={hijosPorNodo}
                  porDependencia={porDependencia}
                  fecha={fecha}
                  depth={depth + 1}
                />
              ))}
            </ul>
          )}
        </div>
      </details>
    </li>
  );
};

const PuestoFila = (props: { puesto: Puesto; fecha: string }) => {
  const { t } = useTranslation(['movilidad', 'organizacion']);
  const { puesto, fecha } = props;
  return (
    <li className="grid grid-cols-[5.5rem_1fr] items-baseline gap-x-2 gap-y-0.5 text-xs">
      <span className="text-muted-foreground tabular-nums">
        {puesto.codigo}
      </span>
      <span className="flex flex-wrap items-center gap-1">
        <span className="font-medium">{puesto.denominacion}</span>
        {puesto.esJefatura && (
          <Badge className="text-2xs">{t('organizacion:common.head')}</Badge>
        )}
        <span className="text-muted-foreground">· {puesto.vinculo}</span>
      </span>
      <span />
      <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-muted-foreground">
        {puesto.ocupantes.length === 0 ? (
          <Badge variant="secondary" className="text-2xs">
            {t('organizacion:common.vacant')}
          </Badge>
        ) : (
          puesto.ocupantes.map((ocupante, index) => (
            <span key={ocupante.personaId}>
              {index > 0 && <span className="pe-2">·</span>}
              <Link
                to="/manager/movilidad/personal/$id"
                params={{ id: ocupante.personaId }}
                search={{ fecha }}
                className="font-medium text-foreground underline underline-offset-2"
              >
                {ocupante.nombre}
              </Link>
              {ocupante.tipo !== 'TITULAR' && (
                <> ({t(`movilidad:tipo.${ocupante.tipo}`)})</>
              )}
              {ocupante.hasta && (
                <>
                  {' '}
                  {t('movilidad:puestos.until', {
                    date: fmt(ocupante.hasta),
                  })}
                </>
              )}
            </span>
          ))
        )}
      </span>
    </li>
  );
};
