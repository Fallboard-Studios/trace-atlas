// ========================================
// midgroundSilhouettes (docs/specs/ROBOT_JOBS_AND_STATIONS.md §1.10, Phase 43 Task 32)
// ========================================
// Everything solid drawn between the two robot layers: the midground factories (body and rooftop
// greeble), the midground scenery, the midground pipe bridges and the stepped ground line. A robot
// changes robot layer only where its box overlaps none of these (animation/layerSwitch.ts), so it
// never pops through one. Bubbles, plumes and light (SILHOUETTE_DECORATION) are not silhouette —
// Crawford's call, 2026-10-08.
//
// Every box is measured from the renderer's own output (svgElementExtent) or its own layout
// function, never a copy of its maths; midgroundSilhouettes.test.tsx holds each against the real
// render over the 121-seed grid.

// ========================================
// IMPORTS
// ========================================
import type { ReactNode } from 'react';

import { getRecipeRow } from './factoryPlacementSystem';
import { getTerrainProfile, type Step } from './terrainProfile';
import type { Box } from '../types/Box';
import { factoryGeometry, type FactoryGeometry } from '../components/actors/factoryGeometry';
import { hashActorId } from '../components/actors/factoryBubbleProps';
import { ROOFTOP_RENDERERS } from '../components/actors/greebles/rooftopGreebles';
import { pipeBridgeLayout, type BridgeRect } from '../components/actors/scenery/pipeBridgeLayout';
import { HAIRLINE_PX, WORLD_GEM } from '../components/actors/material/worldGemMaterial';
import { SCENERY_GEM_ACCENTS, SCENERY_RENDERERS } from '../components/actors/scenery/Scenery';
import { deriveSceneryParams } from '../components/actors/scenery/sceneryParams';
import { WORLD_BOUNDS } from '../constants/sceneDepth';
import { useLocaleStore } from '../stores/localeStore';
import { getLocaleNoiseMap } from '../utils/noiseMaps';
import { svgElementExtent, type Extent } from '../utils/svgElementExtent';
import { ActorType, type Actor } from '../types/Actor';

// ========================================
// CONSTANTS
// ========================================
/** Geometry never reads colour: any palette will do. */
const ANY_HSL = { h: 0, s: 0, l: 50 };
const ANY_COLORS = { body: ANY_HSL, accent: ANY_HSL, greeble: ANY_HSL, illuminated: ANY_HSL };

// ========================================
// HELPERS
// ========================================
const shifted = (e: Extent, dx: number, dy: number): Box => ({ x0: e.x0 + dx, y0: e.y0 + dy, x1: e.x1 + dx, y1: e.y1 + dy });

/**
 * A bridge part's box. Bridges are measured from the layout, not from a renderer, so the 1.5 px
 * hairline they now draw (Phase 44, docs/specs/WORLD_GEM_MATERIAL.md assumption 10) has to be
 * added here: half of it on every side, exactly what `svgElementExtent` adds for a stroked shape.
 */
const rectBox = (r: BridgeRect): Box => {
  const e = WORLD_GEM.others ? HAIRLINE_PX / 2 : 0;
  return { x0: r.x - e, y0: r.y - e, x1: r.x + r.width + e, y1: r.y + r.height + e };
};

/**
 * A factory's body box, then its rooftop greeble's, measured from the greeble renderer with the
 * context Factory.tsx gives it (drawn in the body's translate, outside its scale).
 */
function factorySilhouettes(actor: Actor): Box[] {
  const geometry = factoryGeometry(actor);
  const { box } = geometry;
  const greeble = svgElementExtent(rooftopElement(actor, geometry));
  return greeble ? [box, shifted(greeble, box.x0, box.y0)] : [box];
}

/** A scenery actor's drawn box, measured from its family renderer. Empty for an unknown kind. */
function scenerySilhouettes(actor: Actor): Box[] {
  const extent = svgElementExtent(sceneryElement(actor));
  return extent ? [extent] : [];
}

// ========================================
// API
// ========================================
/** The depth OceanScene draws the actor at — an unresolvable row isn't drawn in any group. */
export const depthOf = (a: Actor) => getRecipeRow(a.config?.district ?? 'dense', a.config?.row ?? -1)?.depth;

/**
 * What OceanScene draws at one depth in front of a robot row: the actors at that depth, and the pipe bridges between
 * its factories as their bar and post rects. The one reading of a depth, for the silhouettes here and for cover.ts.
 * Pure.
 */
export function drawnAtDepth(
  actors: readonly Actor[],
  depth: 'foreground' | 'midground',
): { actors: Actor[]; bridges: BridgeRect[] } {
  const at = actors.filter((a) => depthOf(a) === depth);
  const bridges = pipeBridgeLayout(at.filter((a) => a.type === ActorType.FACTORY)).flatMap(({ bar, post }) => [bar, post]);
  return { actors: at, bridges };
}

/** A locale's placed actors and its ground line. Null for an unknown locale. */
export function placedWorld(localeId: string): { actors: Actor[]; ground: Step[] } | null {
  const locale = useLocaleStore.getState().getLocaleById(localeId);
  if (!locale) return null;
  const noiseMap = getLocaleNoiseMap(localeId, locale.coordinates.x, locale.coordinates.y);
  return { actors: locale.actors, ground: getTerrainProfile(localeId, noiseMap).ground };
}

/**
 * A factory's rooftop greeble as its renderer draws it, with the context Factory.tsx gives it, in
 * the body's frame. `geometry` is the factory's `factoryGeometry(actor)`, which every caller already
 * holds: shift the greeble by its box's top-left corner to reach the scene. Null when there is
 * none: no greeble, or a derelict factory's antenna, which goes dark and which Factory.tsx doesn't
 * draw.
 */
export function rooftopElement(actor: Actor, { width, height, frontCornerX }: FactoryGeometry): ReactNode {
  const type = actor.config?.rooftopGreeble;
  if (!type || (actor.config?.derelict && type === 'antennae')) return null;
  const buildingWidth = width * (actor.scaleX ?? 1);
  return ROOFTOP_RENDERERS[type]({
    buildingWidth,
    buildingHeight: height * (actor.scaleY ?? 1),
    roofY: 1,
    seed: hashActorId(actor.id),
    colors: ANY_COLORS,
    lMultiplier: 1,
    eastLMultiplier: 1,
    westLMultiplier: 1,
    frontCornerX: (frontCornerX / 100) * buildingWidth,
  });
}

/** A scenery actor as its family renderer draws it, in scene units. Null for an unknown kind. */
export function sceneryElement(actor: Actor): ReactNode {
  const kind = actor.config?.kind;
  const renderer = kind ? SCENERY_RENDERERS[kind] : undefined;
  if (!renderer) return null;
  return renderer({
    actor,
    params: deriveSceneryParams(actor),
    cap: 1,
    eastL: 1,
    westL: 1,
    nightDepth: 1,
    accent: { primary: 0, secondary: 0 },
    gems: SCENERY_GEM_ACCENTS,
  });
}

/** The solid boxes one factory or scenery actor draws, at any depth, in scene units. Pure. */
export function actorSilhouettes(actor: Actor): Box[] {
  if (actor.type === ActorType.FACTORY) return factorySilhouettes(actor);
  if (actor.type === ActorType.SCENERY) return scenerySilhouettes(actor);
  return [];
}

/** The ground line's boxes: each step from its higher end down to the scene's bottom. */
export function groundSilhouettes(ground: readonly Step[]): Box[] {
  return ground.map((s) => ({ x0: s.x0, y0: Math.min(s.y0, s.y1), x1: s.x1, y1: WORLD_BOUNDS.height }));
}

/**
 * Everything solid between the robot layers (spec §1.10): every midground actor's silhouettes,
 * then the midground pipe bridges (bar and post), then the ground. Pure.
 */
export function midgroundSilhouettes(actors: readonly Actor[], ground: readonly Step[]): Box[] {
  const mid = drawnAtDepth(actors, 'midground');
  return [...mid.actors.flatMap(actorSilhouettes), ...mid.bridges.map(rectBox), ...groundSilhouettes(ground)];
}

/** A locale's midground silhouettes, from its actors and its ground. [] for an unknown locale. */
export function getMidgroundSilhouettes(localeId: string): Box[] {
  const world = placedWorld(localeId);
  return world ? midgroundSilhouettes(world.actors, world.ground) : [];
}
