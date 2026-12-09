import ELK from 'elkjs/lib/elk.bundled.js';

export const NODE_WIDTH = 260;
export const NODE_HEIGHT = 180;

export type OrgNode = {
  id: string;
  padreId: string | null;
  nivel?: string;
  /** Hierarchical level (DIRECTIVO, APOYO, CONTROL, EJECUTIVO_…); null inherits */
  nivelJerarquico?: string | null;
};

type Point = { x: number; y: number };

/** A horizontal band of the chart by hierarchical level, for its label */
export type OrgBand = {
  id: 'directivo' | 'apoyo' | 'control' | 'ejecutivo' | 'operativo';
  y: number;
  height: number;
};

export type OrgLayout = {
  positions: Record<string, Point>;
  /** points: the drawn polyline, when the layout routes the edge itself */
  edges: { id: string; source: string; target: string; points?: Point[] }[];
  /** Bands of the leveled layout (empty for the plain layered one) */
  bands: OrgBand[];
};

/** Children by parent id; roots = no parent, or a parent not in the list */
export const buildTree = <T extends OrgNode>(nodos: T[]) => {
  const ids = new Set(nodos.map((n) => n.id));
  const children = new Map<string, T[]>();
  const roots: T[] = [];
  for (const n of nodos) {
    if (n.padreId && ids.has(n.padreId)) {
      const list = children.get(n.padreId) ?? [];
      list.push(n);
      children.set(n.padreId, list);
    } else {
      roots.push(n);
    }
  }
  return { roots, children };
};

/** Nodes shown: everything except the descendants of a collapsed node */
export const visibleNodes = <T extends OrgNode>(
  nodos: T[],
  collapsed: ReadonlySet<string>
) => {
  const { roots, children } = buildTree(nodos);
  const out: T[] = [];
  const visit = (n: T) => {
    out.push(n);
    if (collapsed.has(n.id)) return;
    for (const c of children.get(n.id) ?? []) visit(c);
  };
  roots.forEach(visit);
  return out;
};

/** A node and every descendant under it (focusing one branch) */
export const subtreeNodes = <T extends OrgNode>(nodos: T[], id: string) => {
  const { children } = buildTree(nodos);
  const root = nodos.find((n) => n.id === id);
  if (!root) return [];
  const out: T[] = [];
  const visit = (n: T) => {
    out.push(n);
    for (const c of children.get(n.id) ?? []) visit(c);
  };
  visit(root);
  return out;
};

/**
 * Initial collapsed set: everything open when the chart is small; otherwise
 * the roots stay open and every deeper level with children starts folded, so
 * the chart is readable without zooming out too far.
 */
export const defaultCollapsed = <T extends OrgNode>(
  nodos: T[],
  maxNodes = 20,
  maxDepth = 1
) => {
  const collapsed = new Set<string>();
  if (nodos.length < maxNodes) return collapsed;
  const { roots, children } = buildTree(nodos);
  const visit = (n: T, depth: number) => {
    const kids = children.get(n.id) ?? [];
    if (depth >= maxDepth && kids.length > 0) {
      collapsed.add(n.id);
      return;
    }
    for (const c of kids) visit(c, depth + 1);
  };
  roots.forEach((r) => visit(r, 0));
  return collapsed;
};

const elk = new ELK();

/**
 * Support and control: staff bodies, drawn beside the trunk of their parent,
 * each level in its own band (support above control)
 */
const STAFF_LEVELS = ['APOYO', 'CONTROL'] as const;
const STAFF = new Set<string>(STAFF_LEVELS);
/** Order of the executive row: administrative units first, then substantive */
const RANK: Record<string, number> = {
  EJECUTIVO_ADMINISTRATIVO: 0,
  EJECUTIVO_SUSTANTIVO: 1,
};

/**
 * Hierarchical level of each node: its own, or else its parent's (an area
 * takes its unit's). The directive level is not inherited: what hangs from
 * the head without a level of its own has none.
 */
export const nivelesEfectivos = <T extends OrgNode>(nodos: T[]) => {
  const byId = new Map(nodos.map((n) => [n.id, n]));
  const memo = new Map<string, string | null>();
  const of = (n: T, seen: Set<string>): string | null => {
    const known = memo.get(n.id);
    if (known !== undefined) return known;
    let value = n.nivelJerarquico ?? null;
    const parent = n.padreId ? byId.get(n.padreId) : undefined;
    if (!value && parent && !seen.has(parent.id)) {
      seen.add(n.id);
      const inherited = of(parent, seen);
      value = inherited === 'DIRECTIVO' ? null : inherited;
    }
    memo.set(n.id, value);
    return value;
  };
  return new Map(nodos.map((n) => [n.id, of(n, new Set())]));
};

// Spacing of the leveled layout
const GAP_X = 32; // between columns of the executive row
const GAP_TOP = 48; // head → staff band, and between staff bands
const GAP_MAIN = 72; // last staff band (or head) → executive row
const BAR = 28; // the horizontal bar, above the executive row
const TRUNK_GAP = 56; // trunk → staff box
const STACK_GAP = 16; // between stacked boxes
const INDENT = 32; // a stacked box, right of its parent
const STUB = 16; // the stack's vertical line, from the parent's left edge

/**
 * Org-chart layout by hierarchical level, as the official charts are drawn:
 * the head on top; support bodies in a band under it and control bodies in the
 * next one, beside the trunk (alternating right and left across both bands,
 * in their order); the executive units in one row joined by
 * a bar; what depends on each unit (the operative level) stacked under it.
 */
const layoutPorNiveles = <T extends OrgNode>(visible: T[]): OrgLayout => {
  const niveles = nivelesEfectivos(visible);
  const { roots, children } = buildTree(visible);
  const kids = (id: string) => children.get(id) ?? [];
  const H = NODE_HEIGHT;
  const W = NODE_WIDTH;

  // A box and everything under it, stacked and indented: offsets and size
  type Stack = {
    items: { node: T; dx: number; dy: number }[];
    width: number;
    height: number;
  };
  const stackOf = (node: T): Stack => {
    const items: Stack['items'] = [];
    let dy = 0;
    let width = W;
    const visit = (n: T, depth: number) => {
      items.push({ node: n, dx: depth * INDENT, dy });
      width = Math.max(width, depth * INDENT + W);
      dy += H + STACK_GAP;
      for (const c of kids(n.id)) visit(c, depth + 1);
    };
    visit(node, 0);
    return { items, width, height: dy - STACK_GAP };
  };

  const sideHeight = (side: Stack[]) =>
    side.reduce((sum, st) => sum + st.height, 0) +
    Math.max(0, side.length - 1) * GAP_X;
  const sideWidth = (side: Stack[]) =>
    side.length ? TRUNK_GAP + Math.max(...side.map((st) => st.width)) : 0;

  // Per root: its staff by level (right and left of the trunk) and its
  // executive row
  const blocks = roots.map((root) => {
    let turn = 0; // alternates right and left across the staff bands
    const staff = STAFF_LEVELS.map((level) => {
      const right: Stack[] = [];
      const left: Stack[] = [];
      for (const c of kids(root.id)) {
        if (niveles.get(c.id) !== level) continue;
        (turn++ % 2 === 0 ? right : left).push(stackOf(c));
      }
      return { right, left };
    });
    const main = kids(root.id)
      .filter((c) => !STAFF.has(niveles.get(c.id) ?? ''))
      .map((c, i) => ({ c, i, rank: RANK[niveles.get(c.id) ?? ''] ?? 2 }))
      .sort((a, b) => a.rank - b.rank || a.i - b.i)
      .map(({ c }) => stackOf(c));
    const mainWidth =
      main.reduce((sum, st) => sum + st.width, 0) +
      Math.max(0, main.length - 1) * GAP_X;
    // Half-widths of the block around its trunk
    const halfLeft = Math.max(
      W / 2,
      mainWidth / 2,
      ...staff.map((s) => sideWidth(s.left))
    );
    const halfRight = Math.max(
      W / 2,
      mainWidth / 2,
      ...staff.map((s) => sideWidth(s.right))
    );
    return { root, main, staff, mainWidth, halfLeft, halfRight };
  });

  // One band per staff level, as tall as its tallest side in any block
  const staffBands: {
    level: (typeof STAFF_LEVELS)[number];
    y: number;
    height: number;
  }[] = [];
  let bottom = H;
  STAFF_LEVELS.forEach((level, k) => {
    const height = Math.max(
      0,
      ...blocks.map((b) =>
        Math.max(sideHeight(b.staff[k]!.right), sideHeight(b.staff[k]!.left))
      )
    );
    if (height === 0) return;
    const y = bottom + GAP_TOP;
    staffBands.push({ level, y, height });
    bottom = y + height;
  });
  const mainTop = bottom + GAP_MAIN;
  const mainHeight = Math.max(
    0,
    ...blocks.flatMap((b) => b.main.map((st) => st.height))
  );

  const positions: OrgLayout['positions'] = {};
  const edges: OrgLayout['edges'] = [];
  const edge = (source: string, target: string, points: Point[]) =>
    edges.push({ id: `${source}->${target}`, source, target, points });

  // Boxes of a stack from its top-left corner, with the edges inside it
  const place = (st: Stack, x: number, y: number) => {
    for (const { node, dx, dy } of st.items) {
      positions[node.id] = { x: x + dx, y: y + dy };
    }
    for (const { node } of st.items.slice(1)) {
      const parent = positions[node.padreId as string]!;
      const self = positions[node.id]!;
      edge(node.padreId as string, node.id, [
        { x: parent.x + STUB, y: parent.y + H },
        { x: parent.x + STUB, y: self.y + H / 2 },
        { x: self.x, y: self.y + H / 2 },
      ]);
    }
  };

  let left = 0;
  for (const b of blocks) {
    const trunk = left + b.halfLeft;
    left += b.halfLeft + b.halfRight + GAP_X * 2;
    positions[b.root.id] = { x: trunk - W / 2, y: 0 };

    // Staff: stacked down each side, a branch from the trunk to each one
    const side = (stacks: Stack[], dir: 1 | -1, top: number) => {
      let y = top;
      for (const st of stacks) {
        const x = dir === 1 ? trunk + TRUNK_GAP : trunk - TRUNK_GAP - st.width;
        place(st, x, y);
        const top = st.items[0]!.node;
        const box = positions[top.id]!;
        edge(b.root.id, top.id, [
          { x: trunk, y: H },
          { x: trunk, y: box.y + H / 2 },
          { x: dir === 1 ? box.x : box.x + W, y: box.y + H / 2 },
        ]);
        y += st.height + GAP_X;
      }
    };
    STAFF_LEVELS.forEach((level, k) => {
      const band = staffBands.find((s) => s.level === level);
      if (!band) return;
      side(b.staff[k]!.right, 1, band.y);
      side(b.staff[k]!.left, -1, band.y);
    });

    // Executive row, centred on the trunk and joined by a bar
    let x = trunk - b.mainWidth / 2;
    for (const st of b.main) {
      place(st, x, mainTop);
      const top = st.items[0]!.node;
      const cx = x + W / 2;
      edge(b.root.id, top.id, [
        { x: trunk, y: H },
        { x: trunk, y: mainTop - BAR },
        { x: cx, y: mainTop - BAR },
        { x: cx, y: mainTop },
      ]);
      x += st.width + GAP_X;
    }
  }

  const bands: OrgBand[] = [{ id: 'directivo', y: 0, height: H }];
  for (const s of staffBands) {
    bands.push({
      id: s.level === 'APOYO' ? 'apoyo' : 'control',
      y: s.y,
      height: s.height,
    });
  }
  if (mainHeight > 0) {
    bands.push({ id: 'ejecutivo', y: mainTop, height: H });
    if (mainHeight > H) {
      bands.push({
        id: 'operativo',
        y: mainTop + H + STACK_GAP,
        height: mainHeight - H - STACK_GAP,
      });
    }
  }
  return { positions, edges, bands };
};

/**
 * Layout of the visible nodes. With hierarchical levels, the chart is drawn
 * by level (layoutPorNiveles); without any, a top-down layered layout by depth
 * (parent above its children).
 */
export const layoutOrganigrama = async <T extends OrgNode>(
  nodos: T[],
  collapsed: ReadonlySet<string> = new Set()
): Promise<OrgLayout> => {
  const visible = visibleNodes(nodos, collapsed);
  if (visible.some((n) => n.nivelJerarquico)) {
    return layoutPorNiveles(visible);
  }
  const shown = new Set(visible.map((n) => n.id));
  const edges = visible
    .filter((n) => n.padreId && shown.has(n.padreId))
    .map((n) => ({
      id: `${n.padreId}->${n.id}`,
      source: n.padreId as string,
      target: n.id,
    }));
  const graph = await elk.layout({
    id: 'root',
    layoutOptions: {
      'elk.algorithm': 'layered',
      'elk.direction': 'DOWN',
      // Keep several roots on the same top row
      'elk.separateConnectedComponents': 'false',
      'elk.spacing.nodeNode': '32',
      'elk.layered.spacing.nodeNodeBetweenLayers': '64',
      'elk.layered.spacing.edgeNodeBetweenLayers': '24',
      'elk.layered.nodePlacement.strategy': 'NETWORK_SIMPLEX',
    },
    children: visible.map((n) => ({
      id: n.id,
      width: NODE_WIDTH,
      height: NODE_HEIGHT,
    })),
    edges: edges.map((e) => ({
      id: e.id,
      sources: [e.source],
      targets: [e.target],
    })),
  });
  const positions: OrgLayout['positions'] = {};
  for (const c of graph.children ?? []) {
    positions[c.id] = { x: c.x ?? 0, y: c.y ?? 0 };
  }
  return { positions, edges, bands: [] };
};

/** A dependency as `organizacion.organigrama` returns it */
export type Nodo = OrgNode & {
  codigo: string;
  sigla: string | null;
  nombre: string;
  nivel: string;
  nivelJerarquico: string | null;
  jefe: {
    id: string;
    nombre: string;
    tipo: string;
    porDelegacion: boolean;
    /** Account avatar (a storage key), if the person has one */
    imagen: string | null;
  } | null;
  personas: number;
  puestos: number;
  vacantes: number;
};
