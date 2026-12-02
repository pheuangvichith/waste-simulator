import { useEffect, useRef, type ReactNode } from "react";
import type { PageProps } from "./types.ts";
import { cityNames, localize, scenarioNames } from "./copy.ts";

export function Selections({ bundle, lang, cityId, scenarioId, setCity, setScenario }: PageProps) {
  const t = localize(lang);
  return <>
    <label>{t(["ພື້ນທີ່", "Area", "พื้นที่"])}
      <select value={cityId} onChange={(event) => setCity(event.target.value)}>
        {Object.entries(cityNames).filter(([id]) => bundle.city_presets[id]).map(([id, name]) =>
          <option key={id} value={id}>{t(name)}</option>)}
      </select>
    </label>
    <label>{t(["ນະໂຍບາຍ", "Policy", "นโยบาย"])}
      <select value={scenarioId} onChange={(event) => setScenario(event.target.value)}>
        {Object.entries(bundle.scenarios).map(([id, scenario]) =>
          <option key={id} value={id}>{scenarioNames[id] ? t(scenarioNames[id]) : scenario.label}</option>)}
      </select>
    </label>
  </>;
}

export function Dialog({ title, close, children }: { title: string; close: string; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLElement | null>(null);
  useEffect(() => {
    const dialog = ref.current;
    return () => dialog?.close();
  }, []);
  function open() {
    trigger.current = document.activeElement as HTMLElement | null;
    ref.current?.showModal();
  }
  return <>
    <button type="button" onClick={open}>{title}</button>
    <dialog ref={ref} aria-label={title} onClose={() => trigger.current?.focus()}>
      <h2>{title}</h2>
      {children}
      <form method="dialog"><button autoFocus>{close}</button></form>
    </dialog>
  </>;
}
