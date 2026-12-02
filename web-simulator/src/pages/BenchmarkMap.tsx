import { useEffect, useRef, useState } from "react";
import { Focus, Minus, Plus } from "lucide-react";
import maplibregl from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import type { Lang } from "../i18n/translations.ts";
import { localize } from "../workspace/copy.ts";

export type BenchmarkMarker = {
  id: string;
  label: string;
  value: string;
  lon: number;
  lat: number;
  color: string;
  size: number;
  glyph?: string;
};

export type BenchmarkMapProps = {
  markers: BenchmarkMarker[];
  selectedId?: string;
  setSelected: (cityId: string) => void;
  lang: Lang;
  loadingLabel: string;
  unavailableLabel: string;
};

const cityPadding = { top: 80, right: 40, bottom: 34, left: 40 };
const darkStyle = "https://tiles.openfreemap.org/styles/dark";

export default function BenchmarkMap({ markers, selectedId, setSelected, lang, loadingLabel, unavailableLabel }: BenchmarkMapProps) {
  const container = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const mapMarkers = useRef(new Map<string, maplibregl.Marker>());
  const lastSelectedId = useRef(selectedId);
  const [bounds] = useState(() => markers.reduce((extent, { lon, lat }) => extent.extend([lon, lat]), new maplibregl.LngLatBounds()));
  const [status, setStatus] = useState<"loading" | "ready" | "unavailable">("loading");
  const selected = markers.find(({ id }) => id === selectedId);
  const t = localize(lang);

  useEffect(() => {
    if (!container.current) return;
    let map: maplibregl.Map;
    try {
      map = new maplibregl.Map({
        container: container.current,
        ...(bounds.isEmpty() ? { center: [22, 12], zoom: 0 } : { bounds, fitBoundsOptions: { padding: cityPadding, maxZoom: 3 } }),
        dragRotate: false,
        pitchWithRotate: false,
        touchPitch: false,
        scrollZoom: false,
        renderWorldCopies: false,
        attributionControl: { compact: false },
      });
    } catch {
      setStatus("unavailable");
      return;
    }

    mapRef.current = map;
    map.touchZoomRotate.disableRotation();
    const timeout = window.setTimeout(() => setStatus("unavailable"), 15000);
    const fail = () => {
      window.clearTimeout(timeout);
      setStatus("unavailable");
    };
    map.on("error", fail);
    map.on("webglcontextlost", fail);
    map.once("load", () => {
      window.clearTimeout(timeout);
      setStatus((previous) => previous === "unavailable" ? previous : "ready");
    });
    map.setStyle(darkStyle, {
      transformStyle: (_, incoming) => ({
        ...incoming,
        layers: incoming.layers.map((layer) => {
          if (layer.id === "background" && layer.type === "background") {
            return { ...layer, paint: { ...layer.paint, "background-color": "#15263a" } };
          }
          if (layer.id === "water" && layer.type === "fill") {
            return { ...layer, paint: { ...layer.paint, "fill-color": "#0d1b2a" } };
          }
          if (layer.id.startsWith("landcover_ice") || layer.id === "landcover_glacier") {
            if (layer.type === "fill") return { ...layer, paint: { ...layer.paint, "fill-color": "#24374a" } };
          }
          if (layer.id.startsWith("place_country_") && layer.type === "symbol") {
            return { ...layer, paint: { ...layer.paint, "text-color": "#8da4bc", "text-halo-color": "#122133" } };
          }
          return layer;
        }),
      }),
    });

    return () => {
      window.clearTimeout(timeout);
      if (mapRef.current === map) {
        map.remove();
        mapRef.current = null;
      }
      mapMarkers.current.clear();
    };
  }, [bounds]);

  useEffect(() => {
    const map = mapRef.current;
    if (map && status === "unavailable") {
      map.remove();
      mapRef.current = null;
      mapMarkers.current.clear();
    }
  }, [status]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || status !== "ready") return;
    for (const marker of markers) {
      let pin = mapMarkers.current.get(marker.id);
      if (!pin) {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "benchmark-map-marker";
        const symbol = document.createElement("span");
        symbol.className = "benchmark-map-symbol";
        symbol.setAttribute("aria-hidden", "true");
        button.append(symbol);
        button.addEventListener("click", () => setSelected(marker.id));
        pin = new maplibregl.Marker({ element: button }).setLngLat([marker.lon, marker.lat]).addTo(map);
        mapMarkers.current.set(marker.id, pin);
      }
      const button = pin.getElement();
      const symbol = button.firstElementChild as HTMLElement;
      const isSelected = selectedId === marker.id;
      button.setAttribute("aria-pressed", String(isSelected));
      const name = `${marker.label}, ${marker.value}`;
      button.setAttribute("aria-label", name);
      button.title = name;
      symbol.style.color = marker.color;
      symbol.style.width = symbol.style.height = `${marker.size}px`;
      symbol.setAttribute("data-glyph", marker.glyph ?? "");
      symbol.textContent = marker.glyph ?? "";
    }
    if (selected && selected.id !== lastSelectedId.current) {
      if (!map.getBounds().contains([selected.lon, selected.lat])) map.panTo([selected.lon, selected.lat]);
      lastSelectedId.current = selected.id;
    }
  }, [markers, selected, selectedId, setSelected, status]);

  const mapLabel = t(["ແຜນທີ່ເມືອງທົດສອບ", "Stress-test city map", "แผนที่เมืองทดสอบ"]);
  useEffect(() => {
    mapRef.current?.getCanvas().setAttribute("aria-label", mapLabel);
  }, [mapLabel, status]);

  return <div className={`benchmark-map-stage${status === "unavailable" ? " benchmark-map-stage--unavailable" : ""}`}>
    <div className="benchmark-map-canvas" ref={container} data-ready={status === "ready"} aria-hidden={status !== "ready"} />
    {status !== "ready" && <p role="status" aria-busy={status === "loading"}>{status === "loading" ? loadingLabel : unavailableLabel}</p>}
    {status === "ready" && <>
      {selected && <output className="benchmark-map-selected"><span>{selected.label}</span><strong>{selected.value}</strong></output>}
      <div className="benchmark-map-nav" role="group" aria-label={t(["ການຄວບຄຸມແຜນທີ່", "Map navigation", "การควบคุมแผนที่"])}>
        <button type="button" aria-label={t(["ຂະຫຍາຍ", "Zoom in", "ซูมเข้า"])} onClick={() => mapRef.current?.zoomIn()}><Plus size={17} aria-hidden="true" /></button>
        <button type="button" aria-label={t(["ຫຍໍ້", "Zoom out", "ซูมออก"])} onClick={() => mapRef.current?.zoomOut()}><Minus size={17} aria-hidden="true" /></button>
        {!bounds.isEmpty() && <button type="button" aria-label={t(["ສະແດງທຸກເມືອງ", "Fit all cities", "แสดงทุกเมือง"])}
          onClick={() => mapRef.current?.fitBounds(bounds, { padding: cityPadding, maxZoom: 3 })}><Focus size={17} aria-hidden="true" /></button>}
      </div>
    </>}
  </div>;
}
