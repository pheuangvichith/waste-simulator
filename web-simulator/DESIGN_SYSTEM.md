# Waste Simulator design system

Use this playbook when changing the policy workspace. Keep scenario, city,
language, time horizon, and units visible wherever they change a comparison.

## 1. Bold Editorial · `#/`

- Use the deep navy gradient (`#0b1e32 → #102b46`) for the Overview hero.
- Derive the narrative headline from the same comparison as the KPI cards.
  Name changes in overflow, cumulative GHG, and dry-season PM₂.₅.
- Lead with the landfill overflow cliff when relevant. Show the baseline and
  policy years together, for example `Yr 6 → Yr 10`. When neither path
  overflows, lead with the measured GHG change.
- Follow the hero with the three-policy scoreboard. Mark the active scenario
  and keep the baseline visible while the user switches policies.
- Use the proof strip to link the story to model scope and validation.
- Study how climate stories connect a lead observation to evidence in
  [CLEVER°FRANKE’s Africa Climate Mobility Platform](https://www.cleverfranke.com/project/africa-climate-mobility-platform)
  and [Bloomberg Green](https://www.bloomberg.com/green/).

## 2. Modern Analytics · `#/simulator`, `#/reports`, `#/risk`, `#/air`

- Keep the workspace light and make inputs, comparisons, and exports easy to scan.
- Mark the baseline on each policy slider and show a live `base → current` pill
  when a value changes. Keep baseline and current values available to assistive tech.
- Offer the one-click 70% gas capture adjustment when the MCF trap applies.
- Label the `[P05, P95]` band as uncertainty and keep its bounds available in the table.
- Preserve shareable city, policy, and language in the URL hash.
- Use [Seline](https://seline.com/) for dashboard hierarchy,
  [En-ROADS (MIT Sloan / Climate Interactive)](https://en-roads.climateinteractive.org/)
  and [Energy Innovation’s Energy Policy Simulator](https://energypolicy.solutions/)
  for policy controls, and [Our World in Data](https://ourworldindata.org/) for chart context.

## 3. Dark Geospatial Benchmark · `#/benchmark`

- Use a dark map surface and align its comparison banner heading and action
  with the workspace layout. Keep metric, units, legend, and readout together.
- Keep the 10-city stress-test readout usable with the map closed. Show the
  126-country zero-fit validation scatter separately and label both axes.
- See [Electricity Maps](https://app.electricitymaps.com/) and
  [Climate TRACE](https://climatetrace.org/) for map and readout patterns.

## Design tokens

| Token | Role |
| --- | --- |
| Navy `#0b1e32` | Editorial hero, strong comparison headers, and dark map surfaces |
| Teal / Emerald `#147d64` | Positive policy gain, such as lower GHG or harm |
| Amber `#ad6a17` / `#f59e0b` | Reserved for landfill overflow markers and MCF trap warnings |
| Crimson `#b42318` | GHG or harm increases in KPI deltas and charts |

The Overview hero uses amber for caution, including a GHG increase when neither
path overflows. Use emerald for a GHG decrease in that view.

- Use Space Grotesk for display, JetBrains Mono for chart values and aligned
  readouts, and Noto Sans Lao / Noto Sans Thai for their respective scripts.
- Set Lao and Thai headline line height to `1.35` using `:lang(lo)` and `:lang(th)`.
- Pair color with a signed value, label, or marker shape. Give info disclosures
  a summary target of at least `24px × 24px` and keep keyboard focus visible.

## Chart standards

- Use ECharts custom gap shading that splits at each baseline/policy crossing.
- Label Year-15 totals with units and an explicit signed `Δ`. Use the same
  display precision for the verdict and the value. Display rounded zero as `0`.
- At chart widths below `420px`, move endpoint labels into a visible caption
  and set `grid.right: 16`.
- Export charts as 2× PNGs and expose their values in accessible `<details>`
  data tables with a descriptive summary, column headers, and units.

## Agent workflow and pre-commit QA

- Use `frontend-design` to preserve each route’s hierarchy and `ui-ux-pro-max`
  to check responsive layout, accessibility, and interaction.
- Use `systematic-debugging` to reproduce regressions and
  `verification-before-completion` to confirm fixes with fresh evidence.
- Run `npx tsc --noEmit` and `npm run build` from `web-simulator/`.
- Run `make test` from the repo root and confirm all `47/47` tests pass.
- Check zero page-level horizontal overflow at `1440×900` and `375×812`.
  Verify `LA | EN | TH` parity for controls, labels, and scenario readouts.
- Require a clean diff against `main` for the frozen files and directories
  `ds-pipeline/`, `web-simulator/src/engine/v2/`, `web-simulator/src/data/`,
  `web-simulator/WEB_HANDOFF_SPEC.md`, `web-simulator/model_artifacts.schema.json`,
  and `presentation-assets/`.

## Motion rules

- Keep the page header sticky and lightly frosted. Allow smooth scrolling and a back-to-top button.
- Limit the subtle dark-hero cursor spotlight to devices with a fine pointer and hover.
- Use gentle hover, focus, and disclosure transitions.
- Avoid magnetic buttons, 3D tilt cards, custom cursors, and scroll-hiding animations on the hero or primary charts.
- Honor `prefers-reduced-motion: reduce` for every motion effect.
