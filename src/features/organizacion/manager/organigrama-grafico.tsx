import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import {
  Background,
  BackgroundVariant,
  BaseEdge,
  Controls,
  type Edge,
  type EdgeProps,
  getNodesBounds,
  getViewportForBounds,
  Handle,
  type Node,
  type NodeProps,
  Panel,
  Position,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
} from '@xyflow/react';
import { toPng } from 'html-to-image';
import {
  ArrowLeftIcon,
  BriefcaseIcon,
  ChevronDownIcon,
  ChevronRightIcon,
  ChevronsDownUpIcon,
  ChevronsUpDownIcon,
  DownloadIcon,
  UserCheckIcon,
  UsersIcon,
  UserXIcon,
  XIcon,
} from 'lucide-react';
import { useTheme } from 'next-themes';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import '@xyflow/react/dist/style.css';

import { orpc } from '@/lib/orpc/client';
import { fileUrl } from '@/lib/storage';
import { cn } from '@/lib/tailwind/utils';

import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';

import type { Outputs } from '@/server/router';

import {
  buildTree,
  defaultCollapsed,
  layoutOrganigrama,
  nivelesEfectivos,
  NODE_HEIGHT,
  NODE_WIDTH,
  type Nodo,
  type OrgBand,
  subtreeNodes,
} from './organigrama-layout';

type OrgNodeData = {
  nodo: Nodo;
  /** Its own hierarchical level or the one it inherits */
  nivelJerarquico: string | null;
  fecha: string;
  hijas: number;
  collapsed: boolean;
  onToggle: (id: string) => void;
  /** Double-click: show only this branch */
  onFocus: (id: string) => void;
  /** This node is the root of the focused branch */
  focused: boolean;
  /** Show the head's avatar circle beside the card */
  showPeople: boolean;
  /** The card is the parent of the posts view */
  postsMode: boolean;
};
type OrgFlowNode = Node<OrgNodeData, 'dependencia'>;
type BandFlowNode = Node<{ band: OrgBand['id'] }, 'banda'>;
type Puesto = Outputs['movilidad']['puestos'][number];
type PuestoNodeData = { puesto: Puesto; fecha: string };
type PuestoFlowNode = Node<PuestoNodeData, 'puesto'>;
type FlowNode = OrgFlowNode | BandFlowNode | PuestoFlowNode;
type OrgFlowEdge = Edge<{ points: { x: number; y: number }[] }, 'ruta'>;

const BAND_WIDTH = 168;
const BAND_GAP = 48;

/** Post cards of the posts view (under their dependency) */
const POST_WIDTH = 240;
const POST_HEIGHT = 112;
const POST_GAP_X = 24;
const POST_GAP_Y = 28;
const POSTS_PER_ROW = 4;

/** First letters of the given name and the first surname */
const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0]?.toUpperCase() ?? '')
    .join('');

type NivelColor = {
  /** Left rule of the card */
  accent: string;
  /** Ring of the avatar */
  ring: string;
  /** Background and text of the initials */
  avatar: string;
  /** Coverage bar and level dot */
  bar: string;
  /** Hairline on top of the card */
  hairline: string;
  /** Soft glow around the card */
  glow: string;
};

/** One colour per hierarchical level, from the app's chart palette */
const NIVEL_COLOR: Record<string, NivelColor> = {
  DIRECTIVO: {
    accent: 'border-s-chart-3',
    ring: 'ring-chart-3/50',
    avatar: 'bg-chart-3/10 text-foreground',
    bar: 'bg-chart-3',
    hairline: 'via-chart-3/60',
    glow: 'shadow-[0_0_24px_-12px_var(--color-chart-3)]',
  },
  APOYO: {
    accent: 'border-s-chart-2',
    ring: 'ring-chart-2/50',
    avatar: 'bg-chart-2/10 text-foreground',
    bar: 'bg-chart-2',
    hairline: 'via-chart-2/60',
    glow: 'shadow-[0_0_24px_-12px_var(--color-chart-2)]',
  },
  CONTROL: {
    accent: 'border-s-chart-1',
    ring: 'ring-chart-1/50',
    avatar: 'bg-chart-1/10 text-foreground',
    bar: 'bg-chart-1',
    hairline: 'via-chart-1/60',
    glow: 'shadow-[0_0_24px_-12px_var(--color-chart-1)]',
  },
  EJECUTIVO_ADMINISTRATIVO: {
    accent: 'border-s-chart-4',
    ring: 'ring-chart-4/50',
    avatar: 'bg-chart-4/10 text-foreground',
    bar: 'bg-chart-4',
    hairline: 'via-chart-4/60',
    glow: 'shadow-[0_0_24px_-12px_var(--color-chart-4)]',
  },
  EJECUTIVO_SUSTANTIVO: {
    accent: 'border-s-chart-4',
    ring: 'ring-chart-4/50',
    avatar: 'bg-chart-4/10 text-foreground',
    bar: 'bg-chart-4',
    hairline: 'via-chart-4/60',
    glow: 'shadow-[0_0_24px_-12px_var(--color-chart-4)]',
  },
  OPERATIVO: {
    accent: 'border-s-chart-5',
    ring: 'ring-chart-5/50',
    avatar: 'bg-chart-5/10 text-foreground',
    bar: 'bg-chart-5',
    hairline: 'via-chart-5/60',
    glow: 'shadow-[0_0_24px_-12px_var(--color-chart-5)]',
  },
};

const DEFAULT_NIVEL_COLOR: NivelColor = {
  accent: 'border-s-border',
  ring: 'ring-border',
  avatar: 'bg-muted text-muted-foreground',
  bar: 'bg-muted-foreground',
  hairline: 'via-border',
  glow: 'shadow-xs',
};

/** Same colours for the band labels, so each row is identified at a glance */
const BAND_COLOR: Record<OrgBand['id'], string> = {
  directivo: 'bg-chart-3',
  apoyo: 'bg-chart-2',
  control: 'bg-chart-1',
  ejecutivo: 'bg-chart-4',
  operativo: 'bg-chart-5',
};

const OrgNodeCard = ({ data }: NodeProps<OrgFlowNode>) => {
  const { t } = useTranslation(['organizacion']);
  const {
    nodo,
    nivelJerarquico,
    fecha,
    hijas,
    collapsed,
    onToggle,
    onFocus,
    focused,
    showPeople,
    postsMode,
  } = data;
  const color = NIVEL_COLOR[nivelJerarquico ?? ''] ?? DEFAULT_NIVEL_COLOR;
  const jefe = nodo.jefe;
  const cobertura =
    nodo.puestos > 0
      ? Math.min(
          100,
          Math.max(
            0,
            Math.round(((nodo.puestos - nodo.vacantes) / nodo.puestos) * 100)
          )
        )
      : 100;
  return (
    <div
      onDoubleClickCapture={(event) => {
        // Links and buttons keep their own double-click behaviour
        if (postsMode) return;
        if ((event.target as HTMLElement).closest('a, button')) return;
        onFocus(nodo.id);
      }}
      title={t('organizacion:organigrama.focusHint')}
      className={cn(
        // The card itself must receive the double click (React Flow leaves
        // nodes without pointer events when they are not selectable)
        'pointer-events-auto relative flex gap-2 overflow-hidden rounded-lg border border-s-4 bg-card p-2 text-xs text-card-foreground',
        color.accent,
        color.glow,
        focused && 'ring-2 ring-primary/30'
      )}
      style={{ width: NODE_WIDTH, height: NODE_HEIGHT }}
    >
      {/* Glowing hairline, like the reference card */}
      <span
        className={cn(
          'pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent to-transparent',
          color.hairline
        )}
      />
      {!nodo.jefe && (
        <span className="pointer-events-none absolute top-3 -right-8 z-10 w-32 rotate-45 bg-warning-500 py-0.5 text-center text-[0.55rem] font-semibold tracking-wider text-warning-950 uppercase shadow-sm">
          {t('organizacion:common.headless')}
        </span>
      )}
      <Handle
        type="target"
        position={Position.Top}
        className="pointer-events-none! opacity-0!"
      />
      {showPeople && (
        <div className="flex shrink-0 flex-col items-center pt-0.5">
          <span
            className={cn(
              'rounded-full p-0.5',
              nodo.jefe
                ? cn('ring-1', color.ring)
                : 'border-2 border-dashed border-warning-500'
            )}
            title={nodo.jefe?.nombre}
          >
            <Avatar className="size-10">
              {jefe && jefe.imagen && (
                <AvatarImage
                  src={fileUrl(jefe.imagen)}
                  alt={jefe.nombre}
                  className="object-cover"
                />
              )}
              <AvatarFallback
                className={cn(
                  'text-xs font-semibold',
                  nodo.jefe
                    ? color.avatar
                    : 'bg-warning-100 text-warning-700 dark:bg-warning-900/40 dark:text-warning-300'
                )}
              >
                {nodo.jefe ? (
                  initials(nodo.jefe.nombre)
                ) : (
                  <UserXIcon className="size-4" />
                )}
              </AvatarFallback>
            </Avatar>
          </span>
        </div>
      )}
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <div className="flex items-start justify-between gap-1">
          <span
            className="line-clamp-2 text-sm leading-tight font-medium"
            title={nodo.nombre}
          >
            {nodo.nombre}
          </span>
        </div>
        <div className="flex min-w-0 items-center gap-1 text-2xs text-muted-foreground">
          {nodo.sigla && (
            <span className="shrink-0 font-medium">{nodo.sigla}</span>
          )}
          <span
            className={cn('size-1.5 shrink-0 rounded-full', color.bar)}
            aria-hidden
          />
          <span className="shrink-0">
            {t(`organizacion:nivel.${nodo.nivel}`)}
          </span>
          {nivelJerarquico && (
            <>
              <span aria-hidden>·</span>
              <span
                className={cn('truncate', !nodo.nivelJerarquico && 'italic')}
                title={t('organizacion:organigrama.hierarchicalLevel')}
              >
                {t(`organizacion:nivelJerarquico.${nivelJerarquico}`)}
              </span>
            </>
          )}
        </div>
        {/* React Flow disables pointer events on nodes (nothing is selectable
            here); interactive content has to turn them back on */}
        <span className="nodrag nopan pointer-events-auto flex min-w-0 items-center gap-1">
          {nodo.jefe ? (
            <Link
              to="/manager/movilidad/personal/$id"
              params={{ id: nodo.jefe.id }}
              search={{ fecha }}
              className="truncate underline"
            >
              {nodo.jefe.nombre}
            </Link>
          ) : (
            <span className="shrink-0 text-muted-foreground">
              {t('organizacion:common.none')}
            </span>
          )}
          {nodo.jefe && nodo.jefe.tipo !== 'TITULAR' && (
            <span className="shrink-0 text-muted-foreground">
              · {t(`organizacion:tipo.${nodo.jefe.tipo}`)}
            </span>
          )}
        </span>
        <div className="flex items-center gap-2 text-muted-foreground">
          <span
            className="flex items-center gap-0.5"
            title={t('organizacion:common.people')}
            aria-label={`${nodo.personas} ${t('organizacion:common.people')}`}
          >
            <UsersIcon className="size-3" />
            {nodo.personas}
          </span>
          <span
            className="flex items-center gap-0.5"
            title={t('organizacion:common.posts')}
            aria-label={`${nodo.puestos} ${t('organizacion:common.posts')}`}
          >
            <BriefcaseIcon className="size-3" />
            {nodo.puestos}
          </span>
          {nodo.vacantes > 0 && (
            <span
              className="flex items-center gap-0.5 text-warning-700 dark:text-warning-400"
              title={t('organizacion:common.vacancies')}
              aria-label={`${nodo.vacantes} ${t('organizacion:common.vacancies')}`}
            >
              <UserXIcon className="size-3" />
              {nodo.vacantes}
            </span>
          )}
        </div>
        <div className="flex items-center gap-1">
          <span className="w-11 shrink-0 text-[0.55rem] text-muted-foreground">
            {t('organizacion:organigrama.postsLabel')}
          </span>
          <div className="h-1 flex-1 overflow-hidden rounded-full bg-muted">
            <div
              className={cn('h-full rounded-full', color.bar)}
              style={{ width: `${cobertura}%` }}
            />
          </div>
          <span className="w-8 shrink-0 text-right text-[0.55rem] text-muted-foreground tabular-nums">
            {cobertura}%
          </span>
        </div>
        <div className="flex items-center justify-between gap-1">
          <span className="text-[0.55rem] text-muted-foreground">
            {t('organizacion:organigrama.headStatus')}
          </span>
          <span
            className={cn(
              'flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[0.55rem] font-medium',
              nodo.jefe
                ? 'bg-positive-100 text-positive-700 dark:bg-positive-900/40 dark:text-positive-300'
                : 'bg-warning-100 text-warning-700 dark:bg-warning-900/40 dark:text-warning-300'
            )}
          >
            {nodo.jefe ? (
              <UserCheckIcon className="size-2.5" />
            ) : (
              <UserXIcon className="size-2.5" />
            )}
            {nodo.jefe
              ? t('organizacion:organigrama.covered')
              : t('organizacion:common.headless')}
          </span>
        </div>
        <div className="nodrag nopan pointer-events-auto mt-auto flex items-center justify-between gap-2">
          {!postsMode && (
            <Link
              to="/manager/organizacion/estructura"
              search={{ vista: 'organigrama', fecha, puestos: nodo.id }}
              className="underline"
            >
              {t('organizacion:organigrama.seePosts')}
            </Link>
          )}
          {hijas > 0 && !focused && !postsMode && (
            <Button
              variant="secondary"
              size="xs"
              aria-expanded={!collapsed}
              onClick={() => onToggle(nodo.id)}
            >
              {collapsed ? <ChevronRightIcon /> : <ChevronDownIcon />}
              {hijas}
            </Button>
          )}
        </div>
      </div>
      <Handle
        type="source"
        position={Position.Bottom}
        className="pointer-events-none! opacity-0!"
      />
    </div>
  );
};

/** A post hanging from its dependency in the posts view */
const PuestoCard = ({ data }: NodeProps<PuestoFlowNode>) => {
  const { t } = useTranslation(['movilidad', 'organizacion']);
  const { puesto, fecha } = data;
  return (
    <div
      className="pointer-events-auto flex h-full w-full flex-col gap-1 rounded-md border bg-card p-2 text-xs text-card-foreground shadow-xs"
      style={{ width: POST_WIDTH, height: POST_HEIGHT }}
    >
      <Handle
        type="target"
        position={Position.Top}
        className="pointer-events-none! opacity-0!"
      />
      <div className="flex items-start justify-between gap-1">
        <span className="font-mono text-[0.6rem] text-muted-foreground">
          {puesto.codigo}
        </span>
        {puesto.esJefatura && (
          <Badge variant="secondary" className="text-2xs">
            {t('organizacion:common.head')}
          </Badge>
        )}
      </div>
      <span className="line-clamp-2 text-sm leading-tight font-medium">
        {puesto.denominacion}
      </span>
      <span className="text-2xs text-muted-foreground">{puesto.vinculo}</span>
      <div className="mt-auto flex min-w-0 items-center gap-2 overflow-hidden text-2xs">
        {puesto.ocupantes.length === 0 ? (
          <Badge variant="secondary" className="text-2xs">
            {t('organizacion:common.vacant')}
          </Badge>
        ) : (
          puesto.ocupantes.map((ocupante, index) => (
            <span
              key={ocupante.personaId}
              className="flex min-w-0 items-center gap-1"
            >
              {index > 0 && <span className="shrink-0">·</span>}
              <Link
                to="/manager/movilidad/personal/$id"
                params={{ id: ocupante.personaId }}
                search={{ fecha }}
                className="nodrag nopan flex min-w-0 items-center gap-1 underline"
              >
                <Avatar className="size-5 shrink-0">
                  {ocupante.imagen && (
                    <AvatarImage
                      src={fileUrl(ocupante.imagen)}
                      alt={ocupante.nombre}
                      className="object-cover"
                    />
                  )}
                  <AvatarFallback className="bg-muted text-[0.5rem] font-semibold">
                    {initials(ocupante.nombre)}
                  </AvatarFallback>
                </Avatar>
                <span className="truncate">{ocupante.nombre}</span>
              </Link>
              {ocupante.tipo !== 'TITULAR' && (
                <span className="shrink-0 text-muted-foreground">
                  ({t(`movilidad:tipo.${ocupante.tipo}`)})
                </span>
              )}
            </span>
          ))
        )}
      </div>
    </div>
  );
};

/** Label of a band of the leveled layout, left of the chart */
const BandLabel = ({ data, height }: NodeProps<BandFlowNode>) => {
  const { t } = useTranslation(['organizacion']);
  return (
    <div
      className="flex items-center gap-2 ps-2 text-xs font-medium tracking-wide text-muted-foreground uppercase"
      style={{ width: BAND_WIDTH, height }}
    >
      <span
        className={cn('h-5 w-1 shrink-0 rounded-full', BAND_COLOR[data.band])}
        aria-hidden
      />
      {t(`organizacion:banda.${data.band}`)}
    </div>
  );
};

/** An edge drawn along the points the layout routed (trunk, bar, stacks) */
const RouteEdge = ({ id, data, style }: EdgeProps<OrgFlowEdge>) => {
  const points = data?.points ?? [];
  const path = points
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`)
    .join(' ');
  return <BaseEdge id={id} path={path} style={style} />;
};

const nodeTypes = {
  dependencia: OrgNodeCard,
  banda: BandLabel,
  puesto: PuestoCard,
};
const edgeTypes = { ruta: RouteEdge };

const Lienzo = (props: {
  nodos: Nodo[];
  fecha: string;
  puestosId?: string;
  onClosePosts?: () => void;
}) => {
  const { nodos, fecha, puestosId, onClosePosts } = props;
  const { t } = useTranslation(['organizacion', 'movilidad']);
  const { resolvedTheme } = useTheme();
  const { fitView, getNodes } = useReactFlow<FlowNode>();
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(() =>
    defaultCollapsed(nodos)
  );
  // Branch shown alone: the node that was double-clicked and what hangs from it
  const [focusId, setFocusId] = useState<string | null>(null);
  // Avatar circle with the head of each dependency, beside its card
  const [showPeople, setShowPeople] = useState(true);
  const [flow, setFlow] = useState<{
    nodes: FlowNode[];
    edges: Edge[];
  }>({ nodes: [], edges: [] });
  // Fit the chart once, and again when the focused branch changes; folding
  // a node does not move the viewport
  const fittedRef = useRef(false);
  const lastFocusRef = useRef<string | null | undefined>(undefined);
  const modeRef = useRef<'org' | 'posts'>('org');

  const children = useMemo(() => buildTree(nodos).children, [nodos]);
  const niveles = useMemo(() => nivelesEfectivos(nodos), [nodos]);
  const parent = puestosId
    ? (nodos.find((n) => n.id === puestosId) ?? null)
    : null;
  const puestosQuery = useQuery({
    ...orpc.movilidad.puestos.queryOptions({
      input: { fecha, dependenciaId: puestosId, soloVacantes: false },
    }),
    enabled: !!puestosId,
  });
  const visibles = useMemo(
    () => (focusId ? subtreeNodes(nodos, focusId) : nodos),
    [nodos, focusId]
  );
  // The focused branch is a plain small tree: the leveled layout would keep
  // the branch root in the "directive" band, which is not its level
  const visiblesLayout = useMemo(
    () =>
      visibles.map((n) => ({
        ...n,
        nivelJerarquico: focusId
          ? null
          : (niveles.get(n.id) ?? n.nivelJerarquico ?? null),
      })),
    [visibles, niveles, focusId]
  );
  const focusNodo = focusId
    ? (nodos.find((n) => n.id === focusId) ?? null)
    : null;
  // The focused branch shows its children even if it was folded; the real
  // folded set is left untouched, so leaving the branch restores the chart
  const collapsedForLayout = useMemo(() => {
    if (!focusId || !collapsed.has(focusId)) return collapsed;
    const next = new Set(collapsed);
    next.delete(focusId);
    return next;
  }, [collapsed, focusId]);

  const onToggle = useCallback((id: string) => {
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  }, []);
  const onFocus = useCallback((id: string) => {
    // Double-click again on the same node: back to the whole chart
    setFocusId((prev) => (prev === id ? null : id));
  }, []);
  const expandAll = useCallback(() => setCollapsed(new Set()), []);
  const collapseAll = useCallback(
    () =>
      setCollapsed(
        new Set(
          visibles
            .filter((n) => (children.get(n.id)?.length ?? 0) > 0)
            .map((n) => n.id)
        )
      ),
    [visibles, children]
  );

  useEffect(() => {
    if (puestosId) return;
    let cancelled = false;
    layoutOrganigrama(visiblesLayout, collapsedForLayout).then((layout) => {
      if (cancelled) return;
      const byId = new Map(visibles.map((n) => [n.id, n]));
      const boxes: OrgFlowNode[] = Object.entries(layout.positions).map(
        ([id, position]) => ({
          id,
          type: 'dependencia' as const,
          position,
          // Explicit size: getNodesBounds ignores measured DOM sizes when
          // exporting, and without it the last card is cut off
          width: NODE_WIDTH,
          height: NODE_HEIGHT,
          draggable: false,
          data: {
            nodo: byId.get(id) as Nodo,
            nivelJerarquico: niveles.get(id) ?? null,
            fecha,
            hijas: children.get(id)?.length ?? 0,
            collapsed: collapsedForLayout.has(id),
            onToggle,
            onFocus,
            focused: id === focusId,
            showPeople,
            postsMode: false,
          },
        })
      );
      // Band labels left of the leftmost box
      const minX = boxes.length
        ? Math.min(...boxes.map((b) => b.position.x))
        : 0;
      const labels: BandFlowNode[] = layout.bands.map((band) => ({
        id: `banda-${band.id}`,
        type: 'banda' as const,
        position: { x: minX - BAND_WIDTH - BAND_GAP, y: band.y },
        width: BAND_WIDTH,
        height: band.height,
        draggable: false,
        selectable: false,
        data: { band: band.id },
      }));
      setFlow({
        nodes: [...labels, ...boxes],
        edges: layout.edges.map(({ points, ...e }) =>
          points
            ? { ...e, type: 'ruta', data: { points } }
            : { ...e, type: 'smoothstep' }
        ),
      });

      // Another branch (or back to all): fit it. Folding does not refit.
      if (lastFocusRef.current !== focusId) {
        const previous = lastFocusRef.current;
        lastFocusRef.current = focusId;
        if (previous !== undefined) {
          requestAnimationFrame(() =>
            fitView({ padding: 0.15, duration: 200 })
          );
        }
      }
      if (modeRef.current === 'posts') {
        modeRef.current = 'org';
        requestAnimationFrame(() => fitView({ padding: 0.15, duration: 200 }));
      }
    });
    return () => {
      cancelled = true;
    };
  }, [
    visiblesLayout,
    visibles,
    collapsedForLayout,
    fecha,
    children,
    niveles,
    onToggle,
    onFocus,
    focusId,
    showPeople,
    puestosId,
    fitView,
  ]);

  // Posts view: the dependency plus only its own posts, as child cards
  useEffect(() => {
    if (!puestosId || !parent || puestosQuery.isPending) return;
    const posts = puestosQuery.data ?? [];
    const rows: Puesto[][] = [];
    for (let i = 0; i < posts.length; i += POSTS_PER_ROW) {
      rows.push(posts.slice(i, i + POSTS_PER_ROW));
    }
    const widest = Math.max(1, ...rows.map((row) => row.length));
    const totalWidth = widest * POST_WIDTH + (widest - 1) * POST_GAP_X;
    const parentNode: OrgFlowNode = {
      id: parent.id,
      type: 'dependencia',
      position: { x: (totalWidth - NODE_WIDTH) / 2, y: 0 },
      width: NODE_WIDTH,
      height: NODE_HEIGHT,
      draggable: false,
      data: {
        nodo: parent,
        nivelJerarquico: niveles.get(parent.id) ?? null,
        fecha,
        hijas: 0,
        collapsed: false,
        onToggle,
        onFocus,
        focused: false,
        showPeople,
        postsMode: true,
      },
    };
    const postNodes: PuestoFlowNode[] = [];
    rows.forEach((row, rowIndex) => {
      const rowWidth = row.length * POST_WIDTH + (row.length - 1) * POST_GAP_X;
      const startX = (totalWidth - rowWidth) / 2;
      row.forEach((puesto, column) => {
        postNodes.push({
          id: `puesto-${puesto.id}`,
          type: 'puesto',
          position: {
            x: startX + column * (POST_WIDTH + POST_GAP_X),
            y: NODE_HEIGHT + 72 + rowIndex * (POST_HEIGHT + POST_GAP_Y),
          },
          width: POST_WIDTH,
          height: POST_HEIGHT,
          draggable: false,
          data: { puesto, fecha },
        });
      });
    });
    const frame = requestAnimationFrame(() => {
      setFlow({
        nodes: [parentNode, ...postNodes],
        edges: posts.map((puesto) => ({
          id: `puesto-edge-${puesto.id}`,
          source: parent.id,
          target: `puesto-${puesto.id}`,
          type: 'smoothstep',
        })),
      });
      modeRef.current = 'posts';
      fitView({ padding: 0.15, duration: 200 });
    });
    return () => cancelAnimationFrame(frame);
  }, [
    puestosId,
    parent,
    puestosQuery.isPending,
    puestosQuery.data,
    fecha,
    niveles,
    onToggle,
    onFocus,
    showPeople,
    fitView,
  ]);

  useEffect(() => {
    if (fittedRef.current || flow.nodes.length === 0) return;
    fittedRef.current = true;
    const frame = requestAnimationFrame(() =>
      fitView({ padding: 0.12, duration: 200 })
    );
    return () => cancelAnimationFrame(frame);
  }, [flow.nodes.length, fitView]);

  const exportPng = async () => {
    const current = getNodes();
    if (current.length === 0) return;
    const viewport = document.querySelector<HTMLElement>(
      '.react-flow__viewport'
    );
    if (!viewport) return;
    const bounds = getNodesBounds(current);
    const width = Math.ceil(bounds.width) + 80;
    const height = Math.ceil(bounds.height) + 80;
    const { x, y, zoom } = getViewportForBounds(
      bounds,
      width,
      height,
      0.5,
      2,
      40
    );
    const background = getComputedStyle(document.body).backgroundColor;
    const dataUrl = await toPng(viewport, {
      backgroundColor: background,
      width,
      height,
      style: {
        width: `${width}px`,
        height: `${height}px`,
        transform: `translate(${x}px, ${y}px) scale(${zoom})`,
      },
    });
    const link = document.createElement('a');
    link.download = `organigrama-${fecha}.png`;
    link.href = dataUrl;
    link.click();
  };

  return (
    <ReactFlow
      nodes={flow.nodes}
      edges={flow.edges}
      nodeTypes={nodeTypes}
      edgeTypes={edgeTypes}
      className={resolvedTheme === 'dark' ? 'dark' : undefined}
      nodesDraggable={false}
      nodesConnectable={false}
      elementsSelectable={false}
      minZoom={0.1}
      maxZoom={1.5}
      proOptions={{ hideAttribution: true }}
    >
      <Background variant={BackgroundVariant.Dots} gap={16} />
      <Controls showInteractive={false} />
      {puestosId ? (
        <Panel
          position="top-left"
          className="flex flex-wrap items-center gap-2"
        >
          <Button variant="secondary" size="sm" onClick={onClosePosts}>
            <ArrowLeftIcon />
            {t('organizacion:organigrama.backToChart')}
          </Button>
          {parent && (
            <span className="text-xs text-muted-foreground">
              {t('organizacion:organigrama.postsOf', {
                name: parent.nombre,
              })}
            </span>
          )}
          {puestosQuery.isPending && (
            <span className="text-xs text-muted-foreground">
              {t('organizacion:common.loading')}
            </span>
          )}
          {!puestosQuery.isPending && puestosQuery.data?.length === 0 && (
            <span className="text-xs text-muted-foreground">
              {t('movilidad:puestos.noPosts')}
            </span>
          )}
        </Panel>
      ) : (
        <>
          <Panel position="top-left" className="flex flex-wrap gap-1">
            <Button variant="secondary" size="sm" onClick={expandAll}>
              <ChevronsUpDownIcon />
              {t('organizacion:organigrama.expandAll')}
            </Button>
            <Button variant="secondary" size="sm" onClick={collapseAll}>
              <ChevronsDownUpIcon />
              {t('organizacion:organigrama.collapseAll')}
            </Button>
            <Button
              variant={showPeople ? 'default' : 'secondary'}
              size="sm"
              aria-pressed={showPeople}
              onClick={() => setShowPeople((visible) => !visible)}
            >
              <UsersIcon />
              {t('organizacion:organigrama.people')}
            </Button>
          </Panel>
          {focusNodo && (
            <Panel
              position="top-center"
              className="mt-14! flex items-center gap-2 rounded-md border bg-card px-2 py-1 text-xs shadow-sm"
            >
              <span className="text-muted-foreground">
                {t('organizacion:organigrama.focusShowing')}
              </span>
              <span className="flex min-w-0 items-baseline gap-1">
                <span
                  className="max-w-64 truncate font-medium"
                  title={focusNodo.nombre}
                >
                  {focusNodo.nombre}
                </span>
                {focusNodo.sigla && (
                  <span className="shrink-0 text-muted-foreground">
                    ({focusNodo.sigla})
                  </span>
                )}
              </span>
              <Button
                size="xs"
                variant="secondary"
                onClick={() => setFocusId(null)}
              >
                <XIcon />
                {t('organizacion:organigrama.focusAll')}
              </Button>
            </Panel>
          )}
        </>
      )}
      <Panel position="top-right">
        <Button variant="secondary" size="sm" onClick={exportPng}>
          <DownloadIcon />
          {t('organizacion:organigrama.exportPng')}
        </Button>
      </Panel>
    </ReactFlow>
  );
};

/** The org chart as a top-down graph; lazy-loaded by the page */
export default function OrganigramaGrafico(props: {
  nodos: Nodo[];
  fecha: string;
  puestosId?: string;
  onClosePosts?: () => void;
}) {
  return (
    <ReactFlowProvider>
      {/* Keyed by date: another date restarts the default folding */}
      <Lienzo
        key={props.fecha}
        nodos={props.nodos}
        fecha={props.fecha}
        puestosId={props.puestosId}
        onClosePosts={props.onClosePosts}
      />
    </ReactFlowProvider>
  );
}
