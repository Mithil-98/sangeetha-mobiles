/**
 * A small TopoJSON decoder: just enough to turn world-atlas land data into
 * polygons of [longitude, latitude] points for painting the globe texture.
 *
 * TopoJSON stores shared borders once, as "arcs". In a quantized file each
 * arc is a list of integer [dx, dy] steps: the first is a position on an
 * integer grid, every later one is a delta from the point before. The
 * topology's transform turns grid positions back into degrees:
 * lon = x * scale[0] + translate[0], lat = y * scale[1] + translate[1].
 *
 * Polygons refer to arcs by index; a negative index ~i means arc i reversed.
 */

export type Position = [lon: number, lat: number]
export type Ring = Position[]
export type Polygon = Ring[] // outer ring first, then holes

interface Transform {
  scale: [number, number]
  translate: [number, number]
}

type Geometry =
  | { type: 'Polygon'; arcs: number[][] }
  | { type: 'MultiPolygon'; arcs: number[][][] }
  | { type: 'GeometryCollection'; geometries: Geometry[] }
  | { type: string; arcs?: unknown; geometries?: unknown }

export interface Topology {
  type: 'Topology'
  transform?: Transform
  arcs: number[][][]
  objects: Record<string, Geometry>
}

/** Decode every arc to absolute [lon, lat] points. */
export function decodeArcs(topology: Topology): Position[][] {
  const transform = topology.transform
  return topology.arcs.map((arc) => {
    if (!transform) return arc.map(([x, y]) => [x, y] as Position)
    const [sx, sy] = transform.scale
    const [tx, ty] = transform.translate
    let x = 0
    let y = 0
    return arc.map(([dx, dy]) => {
      x += dx
      y += dy
      return [x * sx + tx, y * sy + ty] as Position
    })
  })
}

/** Join a ring's arcs (reversing the negative ones) into one closed ring. */
function ringFrom(indexes: number[], arcs: Position[][]): Ring {
  const ring: Ring = []
  for (const index of indexes) {
    const arc = index < 0 ? arcs[~index].slice().reverse() : arcs[index]
    if (!arc) continue
    // Each arc starts where the previous one ended: skip the repeated point.
    arc.forEach((point, i) => {
      if (i > 0 || ring.length === 0) ring.push(point)
    })
  }
  return ring
}

/** Every polygon in a topology object, whatever mix of geometry types it holds. */
export function polygonsOf(topology: Topology, objectName: string): Polygon[] {
  const arcs = decodeArcs(topology)
  const polygons: Polygon[] = []
  const visit = (geometry: Geometry) => {
    if (geometry.type === 'Polygon') {
      polygons.push((geometry.arcs as number[][]).map((ring) => ringFrom(ring, arcs)))
    } else if (geometry.type === 'MultiPolygon') {
      for (const polygon of geometry.arcs as number[][][]) polygons.push(polygon.map((ring) => ringFrom(ring, arcs)))
    } else if (geometry.type === 'GeometryCollection') {
      for (const child of geometry.geometries as Geometry[]) visit(child)
    }
  }
  const object = topology.objects[objectName]
  if (object) visit(object)
  return polygons
}
