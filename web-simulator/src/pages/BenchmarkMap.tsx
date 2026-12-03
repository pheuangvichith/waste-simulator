import { useEffect, useRef, useState, type ReactNode } from "react";
import { Focus, Minus, Plus } from "lucide-react";
import maplibregl from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import type { Lang } from "../i18n/translations.ts";
import { offlineDarkStyle } from "./benchmark-basemap.ts";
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
  mapLabel: string;
  readout?: ReactNode;
};

const cityPadding = { top: 80, right: 40, bottom: 34, left: 40 };
const darkStyle = "https://tiles.openfreemap.org/styles/dark";

export default function BenchmarkMap({ markers, selectedId, setSelected, lang, loadingLabel, unavailableLabel, mapLabel, readout }: BenchmarkMapProps) {
  const container = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const mapMarkers = useRef(new Map<string, maplibregl.Marker>());
  const lastSelectedId = useRef(selectedId);
  const [bounds] = useState(() => markers.reduce((extent, { lon, lat }) => extent.extend([lon, lat]), new maplibregl.LngLatBounds()));
  const [online, setOnline] = useState(false);
  const [status, setStatus] = useState<"loading" | "ready" | "unavailable">("loading");
  const selected = markers.find(({ id }) => id === selectedId);
  const t = localize(lang);

  useEffect(() => {
    if (!container.current) return;
    const controller = new AbortController();
    let map: maplibregl.Map;
    setStatus("loading");
    setOnline(false);
    try {
      map = new maplibregl.Map({
        container: container.current,
        style: offlineDarkStyle(),
        ...(bounds.isEmpty() ? { center: [22, 12], zoom: 0 } : { bounds, fitBoundsOptions: { padding: cityPadding, maxZoom: 3 } }),
        dragRotate: false,
        pitchWithRotate: false,
        touchPitch: false,
        scrollZoom: false,
        renderWorldCopies: false,
        attributionControl: { compact: true },
      });
    } catch {
      setStatus("unavailable");
      return;
    }

    mapRef.current = map;
    map.touchZoomRotate.disableRotation();
    let usingTiles = false;
    let ready = false;
    let tileTimeout: number | undefined;
    const initialTimeout = window.setTimeout(() => setStatus("unavailable"), 8000);
    function useOffline() {
      if (!usingTiles) return;
      usingTiles = false;
      window.clearTimeout(tileTimeout);
      setOnline(false);
      map.setStyle(offlineDarkStyle(), { diff: false });
    }
    map.on("error", () => {
      if (usingTiles) useOffline();
      else if (!ready) setStatus("unavailable");
    });
    map.on("webglcontextlost", () => setStatus("unavailable"));
    map.once("load", async () => {
      ready = true;
      window.clearTimeout(initialTimeout);
      setStatus("ready");

      try {
        const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(3500)]);
        const response = await fetch(darkStyle, { signal });
        if (!response.ok) return;
        const style: maplibregl.StyleSpecification = await response.json();
        if (controller.signal.aborted || mapRef.current !== map || style.version !== 8 || !style.layers?.length) return;
        usingTiles = true;
        tileTimeout = window.setTimeout(useOffline, 5000);
        map.once("idle", () => {
          if (!usingTiles) return;
          window.clearTimeout(tileTimeout);
          setOnline(true);
        });
        map.setStyle(style, { diff: false });
      } catch {
        useOffline();
      }
    });

    return () => {
      controller.abort();
      window.clearTimeout(initialTimeout);
      window.clearTimeout(tileTimeout);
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
        // The country selector and city table provide the same choices to keyboard users.
        button.tabIndex = -1;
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
      if (!map.getBounds().contains([selected.lon, selected.lat])) map.easeTo({ center: [selected.lon, selected.lat] });
      lastSelectedId.current = selected.id;
    }
  }, [markers, selected, selectedId, setSelected, status]);

  useEffect(() => {
    mapRef.current?.getCanvas().setAttribute("aria-label", mapLabel);
  }, [mapLabel, status]);

  return <div className={`benchmark-map-stage${status === "unavailable" ? " benchmark-map-stage--unavailable" : ""}`}>
    <div className="benchmark-map-canvas" ref={container} data-ready={status === "ready"} aria-hidden={status !== "ready"} />
    {status !== "ready" && <p role="status" aria-busy={status === "loading"}>{status === "loading" ? loadingLabel : unavailableLabel}</p>}
    {readout}
    {status === "ready" && <>
      {!readout && selected && <output className="benchmark-map-selected"><span>{selected.label}</span><strong>{selected.value}</strong></output>}
      {!online && <span className="benchmark-offline">{t(["ແຜນທີ່ອອບລາຍ", "Offline basemap", "แผนที่ออฟไลน์"])}</span>}
      <div className="benchmark-map-nav" role="group" aria-label={t(["ການຄວບຄຸມແຜນທີ່", "Map navigation", "การควบคุมแผนที่"])}>
        <button type="button" aria-label={t(["ຂະຫຍາຍ", "Zoom in", "ซูมเข้า"])} onClick={() => mapRef.current?.zoomIn()}><Plus size={17} aria-hidden="true" /></button>
        <button type="button" aria-label={t(["ຫຍໍ້", "Zoom out", "ซูมออก"])} onClick={() => mapRef.current?.zoomOut()}><Minus size={17} aria-hidden="true" /></button>
        {!bounds.isEmpty() && <button type="button" aria-label={t(["ສະແດງທຸກຈຸດ", "Fit all markers", "แสดงทุกจุด"])}
          onClick={() => mapRef.current?.fitBounds(bounds, { padding: cityPadding, maxZoom: 3 })}><Focus size={17} aria-hidden="true" /></button>}
      </div>
    </>}
  </div>;
}
