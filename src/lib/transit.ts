import "server-only";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Journey, JourneySegment, LineDetail, LineFilter, LineType, Station, TransitLine } from "./transit-types";

type Position = { line: number; is_forward: boolean; position: number };
type Relation = { station: string; line: number; is_forward: boolean };
type RawStation = { name: string; latitude: string; longitude: string; positions: Position[]; relations: Relation[] };
type Node = Station & { positions: Position[]; relations: Relation[] };

const brtColors = ["#ee765c", "#8157b3", "#4988c7", "#e3ae3c", "#de7e99", "#6ca96a", "#198b74", "#d69457", "#6aa5a2", "#aa8066"];
export function lineType(id: number): LineType {
  if ((id >= 101 && id <= 110) || (id >= 121 && id <= 171)) return "brt";
  if (id >= 901 && id <= 910) return "night";
  if (id >= 201 && id <= 399) return "city";
  if (id >= 400 && id <= 451) return "feeder";
  return "special";
}
export function lineColor(id: number): string {
  if (id >= 101 && id <= 110) return brtColors[id - 101];
  const type = lineType(id);
  return type === "brt" ? "#149781" : type === "city" ? "#e69c4c" : type === "feeder" ? "#8177bf" : type === "night" ? "#6679a6" : "#bd7c82";
}
export function normalize(text: string) {
  return text.toLowerCase().replace(/[يى]/g, "ی").replace(/ك/g, "ک").replace(/[۰-۹]/g, d => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d))).replace(/[٠-٩]/g, d => String("٠١٢٣٤٥٦٧٨٩".indexOf(d))).replace(/[\u064b-\u065f\u0670\u200c\u200d]/g, " ").replace(/\s+/g, " ").trim();
}
function distance(a: Pick<Station, "lat" | "lng">, b: Pick<Station, "lat" | "lng">) {
  const rad = Math.PI / 180;
  const dlat = (b.lat - a.lat) * rad;
  const dlng = (b.lng - a.lng) * rad;
  const h = Math.sin(dlat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dlng / 2) ** 2;
  return 12742000 * Math.asin(Math.min(1, Math.sqrt(h)));
}
function publicStation(node: Node): Station {
  return { id: node.id, name: node.name, lat: node.lat, lng: node.lng, lines: node.lines };
}

type Network = { nodes: Map<string, Node>; lines: TransitLine[]; details: Map<number, LineDetail>; cells: Map<string, Node[]>; nearby: Map<string, { node: Node; meters: number }[]> };
let networkCache: Network | undefined;
function cellKey(lat: number, lng: number) { return `${Math.floor(lat / 0.002)}:${Math.floor(lng / 0.002)}`; }
function network(): Network {
  if (networkCache) return networkCache;
  const raw = JSON.parse(readFileSync(join(process.cwd(), "public/data/stations.json"), "utf8")) as Record<string, RawStation>;
  const nodes = new Map<string, Node>();
  const routeStops = new Map<number, { forward: { node: Node; position: number }[]; reverse: { node: Node; position: number }[] }>();
  const cells = new Map<string, Node[]>();
  for (const [id, item] of Object.entries(raw)) {
    const lat = Number(item.latitude), lng = Number(item.longitude);
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < 34 || lat > 37 || lng < 50 || lng > 53) continue;
    const node: Node = { id, name: item.name.trim().replace(/\s+/g, " "), lat, lng, positions: item.positions || [], relations: item.relations || [], lines: [...new Set((item.positions || []).map(p => p.line))].sort((a, b) => a - b) };
    nodes.set(id, node);
    const key = cellKey(lat, lng);
    if (!cells.has(key)) cells.set(key, []);
    cells.get(key)!.push(node);
    for (const position of node.positions) {
      if (!routeStops.has(position.line)) routeStops.set(position.line, { forward: [], reverse: [] });
      routeStops.get(position.line)![position.is_forward ? "forward" : "reverse"].push({ node, position: position.position });
    }
  }
  const details = new Map<number, LineDetail>();
  const lines: TransitLine[] = [];
  for (const [id, stops] of routeStops) {
    stops.forward.sort((a, b) => a.position - b.position);
    stops.reverse.sort((a, b) => a.position - b.position);
    const primary = stops.forward.length ? stops.forward : stops.reverse;
    if (!primary.length) continue;
    const line: TransitLine = { id, type: lineType(id), from: primary[0].node.name, to: primary[primary.length - 1].node.name, stopCount: primary.length, color: lineColor(id) };
    lines.push(line);
    details.set(id, { ...line, stations: primary.map(x => publicStation(x.node)), reverseStations: stops.reverse.map(x => publicStation(x.node)) });
  }
  lines.sort((a, b) => a.id - b.id);
  return networkCache = { nodes, lines, details, cells, nearby: new Map() };
}
export function getLines() { return network().lines; }
export function getLine(id: number) { return network().details.get(id); }
export function getStation(id: string) { const node = network().nodes.get(id); return node ? publicStation(node) : undefined; }
export function stationCount() { return network().nodes.size; }
export function searchStations(query: string, limit = 15): Station[] {
  const term = normalize(query);
  if (!term) return ["2942", "4117", "1172", "4048", "6317", "3379"].map(id => getStation(id)).filter((s): s is Station => Boolean(s));
  return [...network().nodes.values()].filter(node => normalize(node.name).includes(term) || node.id === term || node.lines.some(line => String(line) === term))
    .sort((a, b) => {
      const an = normalize(a.name), bn = normalize(b.name);
      const score = (n: string) => n === term ? 0 : n.startsWith(term) ? 1 : 2;
      return score(an) - score(bn) || a.name.length - b.name.length || a.id.localeCompare(b.id);
    }).slice(0, Math.min(40, Math.max(1, limit))).map(publicStation);
}
export function nearbyStations(lat: number, lng: number, limit = 20) {
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < 34 || lat > 37 || lng < 50 || lng > 53) return [];
  return [...network().nodes.values()].map(node => ({ ...publicStation(node), distance: Math.round(distance({ lat, lng }, node)) })).sort((a, b) => a.distance - b.distance).slice(0, Math.min(40, Math.max(1, limit)));
}
function walkNeighbors(node: Node) {
  const net = network();
  const cached = net.nearby.get(node.id);
  if (cached) return cached;
  const y = Math.floor(node.lat / 0.002), x = Math.floor(node.lng / 0.002);
  const result: { node: Node; meters: number; sameName: boolean }[] = [];
  const name = normalize(node.name);
  // Opposite platforms and terminal bays can be farther apart than ordinary transfers.
  for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) {
    for (const other of net.cells.get(`${y + dy}:${x + dx}`) || []) {
      if (other.id === node.id) continue;
      const meters = distance(node, other);
      if (meters > 450) continue;
      const otherName = normalize(other.name);
      const shortName = name.length < otherName.length ? name : otherName;
      const sameName = shortName.length >= 5 && (name.includes(otherName) || otherName.includes(name));
      if (meters <= 180 || sameName) result.push({ node: other, meters, sameName });
    }
  }
  result.sort((a, b) => a.meters - b.meters);
  const samePlatforms = result.filter(item => item.meters > 180 && item.sameName).sort((a, b) => {
    const common = (candidate: Node) => candidate.lines.filter(line => node.lines.includes(line)).length;
    return common(b.node) - common(a.node) || a.meters - b.meters;
  });
  const selected = [...result.filter(item => item.meters <= 180).slice(0, 14), ...samePlatforms.slice(0, 10)];
  net.nearby.set(node.id, selected);
  return selected;
}

type Edge = { type: "bus" | "walk"; from: string; to: string; line?: number; direction?: boolean; minutes: number; meters?: number };
type Entry = { station: string; lineKey: string; walked: boolean; cost: number; key: string };
class MinHeap {
  items: Entry[] = [];
  push(value: Entry) { let i = this.items.push(value) - 1; while (i > 0) { const p = Math.floor((i - 1) / 2); if (this.items[p].cost <= value.cost) break; this.items[i] = this.items[p]; i = p; } this.items[i] = value; }
  pop(): Entry | undefined { if (!this.items.length) return undefined; const first = this.items[0], last = this.items.pop()!; if (this.items.length) { let i = 0; while (i * 2 + 1 < this.items.length) { let c = i * 2 + 1; if (c + 1 < this.items.length && this.items[c + 1].cost < this.items[c].cost) c++; if (this.items[c].cost >= last.cost) break; this.items[i] = this.items[c]; i = c; } this.items[i] = last; } return first; }
}

/** Estimated station-to-station routing. Dataset positions establish direction; nearby transfers are straight-line approximations. */
export function planJourney(originId: string, destinationId: string, filter: LineFilter = "all"): Journey | null {
  const net = network(), origin = net.nodes.get(originId), destination = net.nodes.get(destinationId);
  if (!origin || !destination || originId === destinationId) return null;
  const heap = new MinHeap(), best = new Map<string, number>(), previous = new Map<string, { key: string; edge: Edge }>();
  const keyFor = (station: string, lineKey: string, walked: boolean) => `${station}|${lineKey}|${walked ? 1 : 0}`;
  const startKey = keyFor(origin.id, "", false);
  best.set(startKey, 0); heap.push({ station: origin.id, lineKey: "", walked: false, cost: 0, key: startKey });
  let final: Entry | undefined, iterations = 0;
  const update = (current: Entry, station: string, lineKey: string, walked: boolean, edge: Edge) => {
    const cost = current.cost + edge.minutes, key = keyFor(station, lineKey, walked);
    if (cost >= (best.get(key) ?? Infinity)) return;
    best.set(key, cost); previous.set(key, { key: current.key, edge }); heap.push({ station, lineKey, walked, cost, key });
  };
  while (heap.items.length && iterations++ < 75000) {
    const current = heap.pop()!;
    if (current.cost !== best.get(current.key)) continue;
    if (current.station === destination.id) { final = current; break; }
    const node = net.nodes.get(current.station)!;
    for (const relation of node.relations) {
      if (filter !== "all" && lineType(relation.line) !== filter) continue;
      const next = net.nodes.get(relation.station);
      if (!next) continue;
      const pos = node.positions.find(p => p.line === relation.line && p.is_forward === relation.is_forward);
      const nextPos = next.positions.find(p => p.line === relation.line && p.is_forward === relation.is_forward);
      if (!pos || !nextPos || nextPos.position <= pos.position) continue;
      const nextLine = `${relation.line}:${relation.is_forward ? 1 : 0}`;
      const isBoarding = !current.lineKey || current.lineKey !== nextLine || current.walked;
      // When paths are otherwise equal, prefer the ordinary daytime line over its night variant.
      // This is only a tie-breaker, not a claim about actual service hours.
      const boarding = (!current.lineKey ? 2 : (isBoarding ? 7 : 0)) + (filter === "all" && isBoarding && lineType(relation.line) === "night" ? 0.01 : 0);
      const ride = Math.max(1, distance(node, next) / 1000 / 17 * 60 + 0.6);
      update(current, next.id, nextLine, false, { type: "bus", from: node.id, to: next.id, line: relation.line, direction: relation.is_forward, minutes: ride + boarding });
    }
    if (!current.walked) for (const nearby of walkNeighbors(node)) {
      update(current, nearby.node.id, current.lineKey, true, { type: "walk", from: node.id, to: nearby.node.id, minutes: Math.max(1, nearby.meters / 75 + 1), meters: nearby.meters });
    }
  }
  if (!final) return null;
  const edges: Edge[] = [];
  let cursor = final.key;
  while (cursor !== startKey) { const prev = previous.get(cursor); if (!prev) break; edges.push(prev.edge); cursor = prev.key; }
  edges.reverse();
  const segments: JourneySegment[] = [];
  let lastDirection: boolean | undefined;
  for (const edge of edges) {
    const from = publicStation(net.nodes.get(edge.from)!), to = publicStation(net.nodes.get(edge.to)!);
    const last = segments[segments.length - 1];
    if (edge.type === "bus" && last?.type === "bus" && last.line === edge.line && lastDirection === edge.direction) {
      last.to = to; last.stopCount++; last.minutes += edge.minutes; last.stops.push(to);
    } else {
      segments.push({ type: edge.type, line: edge.line, lineType: edge.line ? lineType(edge.line) : undefined, color: edge.line ? lineColor(edge.line) : undefined, from, to, stopCount: edge.type === "bus" ? 1 : 0, distance: edge.meters ? Math.round(edge.meters) : undefined, minutes: edge.minutes, stops: [from, to] });
    }
    lastDirection = edge.direction;
  }
  const boardings = segments.filter(s => s.type === "bus").length;
  return { origin: publicStation(origin), destination: publicStation(destination), segments, minutes: Math.max(1, Math.round(final.cost)), transfers: Math.max(0, boardings - 1) };
}
