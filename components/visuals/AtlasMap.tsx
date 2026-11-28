"use client";

// The Bible atlas map: every place with coordinates as a clustered point layer over the same offline relief map used by the routes.
import "maplibre-gl/dist/maplibre-gl.css";
import * as maplibregl from "maplibre-gl";
import { useEffect, useRef } from "react";
import type { AtlasPlaceInfo } from "@/lib/api-client";

export const TYPE_COLOR: Record<string, string> = { city: "#b5532d", region: "#7a5aa6", mountain: "#6b4a2a", valley: "#5a8a4a", water: "#2f7ea3", island: "#2a9d8f", landmark: "#c18a1a", place: "#555555" };

interface Props { places: AtlasPlaceInfo[]; selected: AtlasPlaceInfo | null; label: string; onSelect(id: string): void; focus?: { lon: number; lat: number; zoom?: number } | null }

export function AtlasMap({ places, selected, label, onSelect, focus }: Props) {
  const pin = useRef<maplibregl.Marker | null>(null);
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<maplibregl.Map | null>(null);
  const ready = useRef(false);
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;

  useEffect(() => {
    if (!el.current) return;
    const m = new maplibregl.Map({
      container: el.current,
      attributionControl: false,
      center: [35.2, 31.9],
      zoom: 6,
      style: {
        version: 8,
        sources: {
          relief: { type: "image", url: "/maps/relief.webp", coordinates: [[5.625, 47.0402], [50.625, 47.0402], [50.625, 21.943], [5.625, 21.943]] },
          land: { type: "geojson", data: "/maps/land.json" },
          lakes: { type: "geojson", data: "/maps/lakes.json" },
          rivers: { type: "geojson", data: "/maps/rivers.json" },
          places: { type: "geojson", data: { type: "FeatureCollection", features: [] }, cluster: true, clusterMaxZoom: 8, clusterRadius: 38 },
        },
        layers: [
          { id: "sea", type: "background", paint: { "background-color": "#cfe0e3" } },
          { id: "relief", type: "raster", source: "relief", paint: { "raster-resampling": "linear", "raster-fade-duration": 0 } },
          { id: "land", type: "line", source: "land", paint: { "line-color": "#8a7a58", "line-width": 0.8, "line-opacity": 0.7 } },
          { id: "lakes", type: "fill", source: "lakes", paint: { "fill-color": "#a9cdd9" } },
          { id: "rivers", type: "line", source: "rivers", paint: { "line-color": "#5f9bb5", "line-width": ["interpolate", ["linear"], ["zoom"], 3, 0.8, 8, 2] } },
          { id: "clusters", type: "circle", source: "places", filter: ["has", "point_count"], paint: { "circle-color": "#b5532d", "circle-opacity": 0.78, "circle-radius": ["step", ["get", "point_count"], 14, 10, 18, 40, 24], "circle-stroke-color": "#fff", "circle-stroke-width": 1.5 } },
          { id: "points", type: "circle", source: "places", filter: ["!", ["has", "point_count"]], paint: { "circle-color": ["get", "color"], "circle-radius": ["interpolate", ["linear"], ["zoom"], 4, 3, 10, 7], "circle-stroke-color": "#fff", "circle-stroke-width": 1.2 } },
        ],
      },
    });
    map.current = m;
    m.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-right");
    m.addControl(new maplibregl.AttributionControl({ compact: true, customAttribution: "Dados: OpenBible.info (CC BY 4.0), Theographic (CC BY-SA 4.0), Pleiades (CC BY 3.0)" }));
    m.on("load", () => { ready.current = true; m.fire("atlas-ready" as never); });
    m.on("click", "points", (e) => { const id = e.features?.[0]?.properties?.id; if (id) onSelectRef.current(String(id)); });
    m.on("click", "clusters", async (e) => {
      const f = e.features?.[0]; if (!f) return;
      const src = m.getSource("places") as maplibregl.GeoJSONSource;
      const zoom = await src.getClusterExpansionZoom(Number(f.properties?.cluster_id));
      m.easeTo({ center: (f.geometry as unknown as { coordinates: [number, number] }).coordinates, zoom: zoom + 0.5 });
    });
    for (const l of ["points", "clusters"]) { m.on("mouseenter", l, () => { m.getCanvas().style.cursor = "pointer"; }); m.on("mouseleave", l, () => { m.getCanvas().style.cursor = ""; }); }
    return () => { m.remove(); map.current = null; ready.current = false; };
  }, []);

  useEffect(() => {
    const m = map.current;
    if (!m) return;
    const apply = () => (m.getSource("places") as maplibregl.GeoJSONSource | undefined)?.setData({
      type: "FeatureCollection",
      features: places.map((p) => ({ type: "Feature", properties: { id: p.id, color: TYPE_COLOR[p.t] ?? TYPE_COLOR.place }, geometry: { type: "Point", coordinates: [p.lon, p.lat] } })),
    });
    if (ready.current) apply(); else m.once("load", apply);
  }, [places]);

  // The selected place gets its own pin with the name, drawn above the clusters: it is always visible and sits exactly on the coordinate.
  useEffect(() => {
    const m = map.current;
    pin.current?.remove(); pin.current = null;
    if (!m || !selected) return;
    const box = document.createElement("div");
    box.setAttribute("data-testid", "atlas-pin");
    box.style.cssText = "display:flex;flex-direction:column;align-items:center;pointer-events:none;";
    const tag = document.createElement("span");
    tag.textContent = label;
    tag.style.cssText = "background:#fff;color:#222;border:1px solid #222;border-radius:6px;padding:1px 6px;font:600 12px system-ui;white-space:nowrap;margin-bottom:2px;";
    const dot = document.createElement("span");
    dot.style.cssText = "width:16px;height:16px;border-radius:50%;background:#ffd34d;border:3px solid #222;box-shadow:0 0 0 4px rgba(255,211,77,.45);";
    box.append(tag, dot);
    pin.current = new maplibregl.Marker({ element: box, anchor: "bottom", offset: [0, 8] }).setLngLat([selected.lon, selected.lat]).addTo(m);
  }, [selected, label]);
  useEffect(() => { const m = map.current; if (m && focus) m.easeTo({ center: [focus.lon, focus.lat], zoom: focus.zoom ?? 9, duration: 700 }); }, [focus]);

  return <div ref={el} className="h-[55vh] min-h-[320px] w-full overflow-hidden rounded-control border border-line" role="application" aria-label="Atlas" />;
}
