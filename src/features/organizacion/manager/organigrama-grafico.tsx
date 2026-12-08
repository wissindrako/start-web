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
  MiniMap,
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
  BriefcaseIcon,
  ChevronDownIcon,
  ChevronRightIcon,
  ChevronsDownUpIcon,
  ChevronsUpDownIcon,
  DownloadIcon,
  UsersIcon,
  UserXIcon,
} from 'lucide-react';
import { useTheme } from 'next-themes';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import '@xyflow/react/dist/style.css';

import { cn } from '@/lib/tailwind/utils';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';

import {
  buildTree,
  defaultCollapsed,
  layoutOrganigrama,
  nivelesEfectivos,
  NODE_HEIGHT,
  NODE_WIDTH,
  type Nodo,
  type OrgBand,
} from './organigrama-layout';

type OrgNodeData = {
  nodo: Nodo;
  /** Its own hierarchical level or the one it inherits */
  nivelJerarquico: string | null;
  fecha: string;
  hijas: number;
  collapsed: boolean;
  onToggle: (id: string) => void;
};
type OrgFlowNode = Node<OrgNodeData, 'dependencia'>;
type BandFlowNode = Node<{ band: OrgBand['id'] }, 'banda'>;
type FlowNode = OrgFlowNode | BandFlowNode;
type OrgFlowEdge = Edge<{ points: { x: number; y: number }[] }, 'ruta'>;

const BAND_WIDTH = 168;
const BAND_GAP = 48;

/** A colour per level, so the chart can be read at a glance */
const LEVEL_ACCENT: Record<string, string> = {
  DIRECCION: 'border-s-primary',
  UNIDAD: 'border-s-neutral-400 dark:border-s-neutral-500',
  AREA: 'border-s-neutral-300 dark:border-s-neutral-600',
};

const OrgNodeCard = ({ data }: NodeProps<OrgFlowNode>) => {
  const { t } = useTranslation(['organizacion']);
  const { nodo, nivelJerarquico, fecha, hijas, collapsed, onToggle } = data;
  return (
    <div
      className={cn(
        'flex flex-col gap-1 rounded-md border border-s-4 bg-card p-2 text-xs text-card-foreground shadow-xs',
        LEVEL_ACCENT[nodo.nivel] ?? 'border-s-border',
        !nodo.jefe && 'ring-1 ring-warning-400 dark:ring-warning-600'
      )}
      style={{ width: NODE_WIDTH, height: NODE_HEIGHT }}
    >
      <Handle type="target" position={Position.Top} className="opacity-0!" />
      <div className="flex items-start justify-between gap-2">
        <span className="line-clamp-2 text-sm leading-tight font-medium">
          {nodo.nombre}
          {nodo.sigla && (
            <span className="font-normal text-muted-foreground">
              {' '}
              ({nodo.sigla})
            </span>
          )}
        </span>
        <Badge variant="secondary" className="shrink-0 text-2xs">
          {t(`organizacion:nivel.${nodo.nivel}`)}
        </Badge>
      </div>
      {/* React Flow disables pointer events on nodes (nothing is selectable
          here); interactive content has to turn them back on */}
      <span className="nodrag nopan pointer-events-auto truncate">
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
          <span className="font-medium text-warning-600 dark:text-warning-400">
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
        {nivelJerarquico && (
          <span
            className={cn(
              'ms-auto truncate text-2xs',
              !nodo.nivelJerarquico && 'italic'
            )}
            title={t('organizacion:organigrama.hierarchicalLevel')}
          >
            {t(`organizacion:nivelJerarquico.${nivelJerarquico}`)}
          </span>
        )}
      </div>
      <div className="nodrag nopan pointer-events-auto mt-auto flex items-center justify-between gap-2">
        <Link
          to="/manager/movilidad/puestos"
          search={{ dependenciaId: nodo.id, fecha, vista: 'arbol' }}
          className="underline"
        >
          {t('organizacion:organigrama.seePosts')}
        </Link>
        {hijas > 0 && (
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
      <Handle type="source" position={Position.Bottom} className="opacity-0!" />
    </div>
  );
};

/** Label of a band of the leveled layout, left of the chart */
const BandLabel = ({ data, height }: NodeProps<BandFlowNode>) => {
  const { t } = useTranslation(['organizacion']);
  return (
    <div
      className="flex items-center border-s-2 border-primary/40 ps-2 text-xs font-medium tracking-wide text-muted-foreground uppercase"
      style={{ width: BAND_WIDTH, height }}
    >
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

const nodeTypes = { dependencia: OrgNodeCard, banda: BandLabel };
const edgeTypes = { ruta: RouteEdge };

const Lienzo = (props: { nodos: Nodo[]; fecha: string }) => {
  const { nodos, fecha } = props;
  const { t } = useTranslation(['organizacion']);
  const { resolvedTheme } = useTheme();
  const { fitView, getNodes } = useReactFlow<FlowNode>();
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(() =>
    defaultCollapsed(nodos)
  );
  const [flow, setFlow] = useState<{
    nodes: FlowNode[];
    edges: Edge[];
  }>({ nodes: [], edges: [] });
  // Fit the chart once, so folding a branch does not move the viewport
  const fittedRef = useRef(false);

  const children = useMemo(() => buildTree(nodos).children, [nodos]);
  const niveles = useMemo(() => nivelesEfectivos(nodos), [nodos]);
  const onToggle = useCallback((id: string) => {
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  }, []);
  const expandAll = useCallback(() => setCollapsed(new Set()), []);
  const collapseAll = useCallback(
    () =>
      setCollapsed(
        new Set(
          nodos
            .filter((n) => (children.get(n.id)?.length ?? 0) > 0)
            .map((n) => n.id)
        )
      ),
    [nodos, children]
  );

  useEffect(() => {
    let cancelled = false;
    layoutOrganigrama(nodos, collapsed).then((layout) => {
      if (cancelled) return;
      const byId = new Map(nodos.map((n) => [n.id, n]));
      const boxes: OrgFlowNode[] = Object.entries(layout.positions).map(
        ([id, position]) => ({
          id,
          type: 'dependencia' as const,
          position,
          draggable: false,
          data: {
            nodo: byId.get(id) as Nodo,
            nivelJerarquico: niveles.get(id) ?? null,
            fecha,
            hijas: children.get(id)?.length ?? 0,
            collapsed: collapsed.has(id),
            onToggle,
          },
        })
      );
      // Band labels left of the leftmost box
      const minX = Math.min(...boxes.map((b) => b.position.x));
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
    });
    return () => {
      cancelled = true;
    };
  }, [nodos, collapsed, fecha, children, niveles, onToggle]);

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
      <MiniMap pannable zoomable />
      <Panel position="top-left" className="flex gap-1">
        <Button variant="secondary" size="sm" onClick={expandAll}>
          <ChevronsUpDownIcon />
          {t('organizacion:organigrama.expandAll')}
        </Button>
        <Button variant="secondary" size="sm" onClick={collapseAll}>
          <ChevronsDownUpIcon />
          {t('organizacion:organigrama.collapseAll')}
        </Button>
      </Panel>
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
}) {
  return (
    <ReactFlowProvider>
      {/* Keyed by date: another date restarts the default folding */}
      <Lienzo key={props.fecha} nodos={props.nodos} fecha={props.fecha} />
    </ReactFlowProvider>
  );
}
