"use client";

import { useEffect, useRef, useState } from "react";
import { Crosshair, Minus, Plus } from "lucide-react";
import type { Map as LeafletMap, LayerGroup } from "leaflet";
import type { Journey, LineDetail, Station } from "@/lib/transit-types";

interface MapProps {
  line?: LineDetail | null;
  journey?: Journey | null;
  points?: Station[];
  highlight?: Station | null;
  reverse?: boolean;
  onLocate?: () => void;
  className?: string;
}

export default function TransitMap({ line, journey, points, highlight, reverse = false, onLocate, className = "" }: MapProps) {
  const element = useRef<HTMLDivElement>(null);
  const map = useRef<LeafletMap | null>(null);
  const layers = useRef<LayerGroup | null>(null);
  const leaflet = useRef<typeof import("leaflet") | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let canceled = false;
    let instance: LeafletMap | undefined;
    let resizeTimer: ReturnType<typeof setTimeout> | undefined;
    import("leaflet").then(L => {
      if (canceled || !element.current) return;
      leaflet.current = L;
      instance = L.map(element.current, { zoomControl: false, scrollWheelZoom: false, attributionControl: true }).setView([35.72, 51.41], 11);
      L.tileLayer("https://{s}.tile.openstreetmap.fr/hot/{z}/{x}/{y}.png", {
        maxZoom: 19,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank">OpenStreetMap contributors</a> · <a href="https://www.hotosm.org/" target="_blank">HOT</a> · OSM France',
      }).addTo(instance);
      layers.current = L.layerGroup().addTo(instance);
      map.current = instance;
      setReady(true);
      resizeTimer = setTimeout(() => { if (!canceled && map.current === instance) instance?.invalidateSize(); }, 100);
    });
    return () => { canceled = true; if (resizeTimer) clearTimeout(resizeTimer); instance?.stop(); instance?.remove(); map.current = null; layers.current = null; };
  }, []);

  useEffect(() => {
    const L = leaflet.current, m = map.current, group = layers.current;
    if (!ready || !L || !m || !group) return;
    group.clearLayers();
    const coordinates: [number, number][] = [];
    const addPoint = (station: Station, color: string, big = false) => {
      const coord: [number, number] = [station.lat, station.lng];
      coordinates.push(coord);
      const marker = L.circleMarker(coord, { radius: big ? 7 : 4.2, weight: big ? 3 : 2, color: "#ffffff", fillColor: color, fillOpacity: 1 }).addTo(group);
      const popup = document.createElement("div");
      popup.className = "map-popup";
      const name = document.createElement("strong"); name.textContent = station.name; popup.appendChild(name);
      const code = document.createElement("span"); code.textContent = `کد ایستگاه ${station.id}`; popup.appendChild(code);
      marker.bindPopup(popup);
    };
    if (journey) {
      for (const segment of journey.segments) {
        const coords: [number, number][] = segment.stops.map(s => [s.lat, s.lng]);
        if (coords.length > 1) {
          L.polyline(coords, { color: "#ffffff", weight: 8, opacity: 0.9, lineCap: "round" }).addTo(group);
          L.polyline(coords, { color: segment.type === "walk" ? "#8a9b97" : segment.color || "#168c76", weight: segment.type === "walk" ? 3 : 5, dashArray: segment.type === "walk" ? "5, 8" : undefined, opacity: 0.95, lineCap: "round" }).addTo(group);
        }
        segment.stops.forEach((s, i) => addPoint(s, segment.color || "#168c76", i === 0 || i === segment.stops.length - 1));
      }
    } else if (points?.length) {
      points.forEach((station, i) => addPoint(station, "#0d8b73", i === 0));
    } else if (line) {
      const stations = reverse && line.reverseStations.length ? line.reverseStations : line.stations;
      const coords: [number, number][] = stations.map(s => [s.lat, s.lng]);
      if (coords.length > 1) {
        L.polyline(coords, { color: "#fff", weight: 8, opacity: 0.95 }).addTo(group);
        L.polyline(coords, { color: line.color, weight: 4.5, opacity: 0.95 }).addTo(group);
      }
      stations.forEach((station, i) => addPoint(station, line.color, i === 0 || i === stations.length - 1));
    }
    if (coordinates.length === 1) m.setView(coordinates[0], 15);
    else if (coordinates.length > 1) m.fitBounds(L.latLngBounds(coordinates), { padding: [35, 35], maxZoom: 14, animate: false });
    const resizeTimer = setTimeout(() => { if (map.current === m) m.invalidateSize(); }, 120);
    return () => clearTimeout(resizeTimer);
  }, [ready, line, journey, points, reverse]);

  useEffect(() => {
    if (highlight && map.current) map.current.flyTo([highlight.lat, highlight.lng], 15, { duration: 0.8 });
  }, [highlight, ready]);

  return <div className={`map-shell ${className}`}>
    <div ref={element} className="leaflet-map" aria-label="نقشه تعاملی تهران" />
    <div className="map-controls" dir="ltr">
      <button type="button" title="بزرگ‌نمایی نقشه" aria-label="بزرگ‌نمایی نقشه" onClick={() => map.current?.zoomIn()}><Plus size={17} /></button>
      <button type="button" title="کوچک‌نمایی نقشه" aria-label="کوچک‌نمایی نقشه" onClick={() => map.current?.zoomOut()}><Minus size={17} /></button>
      {onLocate && <button type="button" title="ایستگاه‌های نزدیک من" aria-label="ایستگاه‌های نزدیک من" onClick={onLocate}><Crosshair size={16} /></button>}
    </div>
    <div className="map-watermark"><span className="map-watermark-dot" /> {journey ? "مسیر پیشنهادی" : points?.length ? "ایستگاه‌های نزدیک" : "نمای شماتیک خط"}</div>
  </div>;
}
