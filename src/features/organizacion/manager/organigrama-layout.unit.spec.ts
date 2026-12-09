import { describe, expect, it } from 'vitest';

import {
  defaultCollapsed,
  layoutOrganigrama,
  nivelesEfectivos,
  NODE_HEIGHT,
  NODE_WIDTH,
  subtreeNodes,
  visibleNodes,
} from './organigrama-layout';

const n = (id: string, padreId: string | null) => ({ id, padreId });

const pick =
  (positions: Record<string, { x: number; y: number }>) => (id: string) => {
    const pos = positions[id];
    if (!pos) throw new Error(`missing ${id}`);
    return pos;
  };

describe('organigrama layout', () => {
  const tree = [
    n('a', null),
    n('b', 'a'),
    n('c', 'a'),
    n('d', 'b'),
    n('x', null),
    n('y', 'gone'), // parent not in force: acts as a root
  ];

  it('puts each parent above its children', async () => {
    const { edges, positions: p } = await layoutOrganigrama(tree);
    const positions: Record<string, { x: number; y: number }> = p;
    const at = pick(positions);
    expect(Object.keys(positions).sort()).toEqual([
      'a',
      'b',
      'c',
      'd',
      'x',
      'y',
    ]);
    for (const e of edges) {
      expect(at(e.source).y).toBeLessThan(at(e.target).y);
    }
    expect(at('b').y).toBe(at('c').y);
  });

  it('excludes the descendants of collapsed nodes', async () => {
    const { positions } = await layoutOrganigrama(tree, new Set(['a']));
    expect(positions.b).toBeUndefined();
    expect(positions.d).toBeUndefined();
    expect(positions.a).toBeDefined();
    expect(visibleNodes(tree, new Set(['b'])).map((v) => v.id)).not.toContain(
      'd'
    );
  });

  it('supports several roots without edges between them', async () => {
    const { edges, positions: p } = await layoutOrganigrama(tree);
    const positions: Record<string, { x: number; y: number }> = p;
    const at = pick(positions);
    expect(edges.some((e) => e.target === 'x' || e.target === 'y')).toBe(false);
    expect(at('x').y).toBe(at('a').y);
  });

  it('collapses below the roots only on big charts', () => {
    expect(defaultCollapsed(tree).size).toBe(0);
    const big = [n('r', null), n('u', 'r'), n('v', 'u'), n('w', 'v')];
    for (let i = 0; i < 40; i++) big.push(n(`f${i}`, 'r'));
    expect([...defaultCollapsed(big)]).toEqual(['u']);
  });

  it('takes a node and all its descendants', () => {
    expect(subtreeNodes(tree, 'b').map((v) => v.id)).toEqual(['b', 'd']);
    expect(subtreeNodes(tree, 'a').map((v) => v.id)).toEqual([
      'a',
      'b',
      'd',
      'c',
    ]);
    expect(subtreeNodes(tree, 'gone')).toEqual([]);
  });
});

describe('organigrama layout by hierarchical level', () => {
  const l = (id: string, padreId: string | null, nivel: string | null) => ({
    id,
    padreId,
    nivelJerarquico: nivel,
  });
  // Head; a support area and two control units; executive units with areas
  const org = [
    l('dir', null, 'DIRECTIVO'),
    l('apoyo', 'dir', 'APOYO'),
    l('ctl1', 'dir', 'CONTROL'),
    l('ctl2', 'dir', 'CONTROL'),
    l('sus1', 'dir', 'EJECUTIVO_SUSTANTIVO'),
    l('adm1', 'dir', 'EJECUTIVO_ADMINISTRATIVO'),
    l('adm1-a', 'adm1', null),
    l('adm1-b', 'adm1', null),
    l('adm2', 'dir', 'EJECUTIVO_ADMINISTRATIVO'),
    l('adm2-a', 'adm2', null),
    l('sus1-a', 'sus1', null),
    l('suelta', 'dir', null), // no level: in the executive row, last
  ];
  const staff = ['apoyo', 'ctl1', 'ctl2'];
  const units = ['adm1', 'adm2', 'sus1', 'suelta'];
  const areas = [
    ['adm1-a', 'adm1'],
    ['adm1-b', 'adm1'],
    ['adm2-a', 'adm2'],
    ['sus1-a', 'sus1'],
  ] as const;

  it('areas inherit their unit level; the head level is not inherited', () => {
    const niveles = nivelesEfectivos(org);
    expect(niveles.get('adm1-a')).toBe('EJECUTIVO_ADMINISTRATIVO');
    expect(niveles.get('sus1-a')).toBe('EJECUTIVO_SUSTANTIVO');
    expect(niveles.get('suelta')).toBeNull();
  });

  it('puts the head on top, staff in a middle band beside the trunk, units in one row and areas under their unit', async () => {
    const { positions, edges, bands } = await layoutOrganigrama(org);
    const at = pick(positions);
    expect(Object.keys(positions).sort()).toEqual(org.map((o) => o.id).sort());

    const head = at('dir');
    const trunk = head.x + NODE_WIDTH / 2;
    const unitTop = at('adm1').y;
    for (const id of staff) {
      const box = at(id);
      expect(box.y).toBeGreaterThan(head.y + NODE_HEIGHT);
      expect(box.y + NODE_HEIGHT).toBeLessThan(unitTop);
      // Fully on one side of the trunk
      expect(box.x > trunk || box.x + NODE_WIDTH < trunk).toBe(true);
    }
    // Support alone in its band, above the control band
    expect(at('apoyo').y + NODE_HEIGHT).toBeLessThan(at('ctl1').y);
    expect(at('ctl1').y).toBe(at('ctl2').y);
    // Alternating: first to the right, second to the left, third right
    expect(at('apoyo').x).toBeGreaterThan(trunk);
    expect(at('ctl1').x + NODE_WIDTH).toBeLessThan(trunk);
    expect(at('ctl2').x).toBeGreaterThan(trunk);

    for (const id of units) expect(at(id).y).toBe(unitTop);
    // Administrative units first, then substantive, then those without level
    const xs = units.map((id) => at(id).x);
    expect([...xs].sort((a, b) => a - b)).toEqual(xs);

    for (const [area, unit] of areas) {
      expect(at(area).y).toBeGreaterThan(at(unit).y + NODE_HEIGHT - 1);
      expect(at(area).x).toBeGreaterThan(at(unit).x);
      expect(at(area).x).toBeLessThan(at(unit).x + NODE_WIDTH);
    }

    // No two boxes overlap
    const ids = Object.keys(positions);
    for (const a of ids) {
      for (const b of ids) {
        if (a >= b) continue;
        const p = at(a);
        const q = at(b);
        const apart =
          p.x + NODE_WIDTH <= q.x ||
          q.x + NODE_WIDTH <= p.x ||
          p.y + NODE_HEIGHT <= q.y ||
          q.y + NODE_HEIGHT <= p.y;
        expect(apart, `${a} overlaps ${b}`).toBe(true);
      }
    }

    // Every edge is routed, starting under its parent's box
    expect(edges).toHaveLength(org.length - 1);
    for (const e of edges) {
      const first = e.points?.[0];
      expect(first?.y).toBe(at(e.source).y + NODE_HEIGHT);
    }
    expect(bands.map((b) => b.id)).toEqual([
      'directivo',
      'apoyo',
      'control',
      'ejecutivo',
      'operativo',
    ]);
  });

  it('keeps the bands when a unit is collapsed', async () => {
    const { positions } = await layoutOrganigrama(org, new Set(['adm1']));
    expect(positions['adm1-a']).toBeUndefined();
    expect(positions.adm1?.y).toBe(positions.sus1?.y);
  });

  it('falls back to the layered layout when nothing has a level', async () => {
    const plain = org.map((o) => ({ ...o, nivelJerarquico: null }));
    const { edges, bands } = await layoutOrganigrama(plain);
    expect(bands).toEqual([]);
    expect(edges.every((e) => e.points === undefined)).toBe(true);
  });
});
