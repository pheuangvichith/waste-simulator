import { useEffect, useRef, useState } from "react";
import maplibregl from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import type { Global10CityRow } from "../engine/v2/types.ts";
import type { Lang } from "../i18n/translations.ts";
import { localize } from "../workspace/copy.ts";

export default function BenchmarkMap({ cities, lang }: { cities: Global10CityRow[]; lang: Lang }) {
  const ref = useRef<HTMLDivElement>(null);
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);
  const t = localize(lang);
  useEffect(() => {
    if (!ref.current) return;
    let map: maplibregl.Map;
    try {
      map = new maplibregl.Map({ container: ref.current, style: "https://tiles.openfreemap.org/styles/positron",
        center: [102.63, 17.98], zoom: 2 });
    } catch {
      setFailed(true);
      return;
    }
    map.on("error", () => setFailed(true));
    map.on("load", () => {
      setLoaded(true);
      for (const city of cities) {
        new maplibregl.Marker({ color: "#147d64" }).setLngLat([city.lon, city.lat])
          .setPopup(new maplibregl.Popup().setText(city.city_id)).addTo(map);
      }
    });
    return () => map.remove();
  }, [cities]);
  return <div className="map-wrap">
    {failed && <p role="status" className="p-3">{t(["ໂຫຼດແຜນທີ່ບໍ່ໄດ້ ເບິ່ງຕາຕະລາງໄດ້", "Map unavailable. The table is still available.", "โหลดแผนที่ไม่ได้ ยังดูตารางได้"])}</p>}
    {!loaded && !failed && <p role="status" aria-busy="true" className="muted p-3">{t(["ກຳລັງໂຫຼດແຜນທີ່…", "Loading map tiles…", "กำลังโหลดแผนที่…"])}</p>}
    <div ref={ref} style={{ height: failed ? 0 : 340 }} />
  </div>;
}
