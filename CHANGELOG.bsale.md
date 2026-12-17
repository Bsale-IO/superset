# Bsale Superset Fork — Changelog

All **Bsale-specific** changes layered on top of the Apache Superset fork
([`aobispo-bsale/superset`](https://github.com/aobispo-bsale/superset)) are documented
in this file. It is intentionally separate from the upstream `CHANGELOG.md`
(which tracks Apache Superset releases) so that the Bsale patch set is easy to
audit when rebasing onto newer Superset versions.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project follows [Semantic Versioning](https://semver.org/) with a
`-bsale.N` pre-release suffix identifying the N-th iteration on top of an
upstream release.

Each release maps 1:1 to an ECR tag in the `superset-frontend-assets`
repository (e.g. version `6.0.0-bsale.1` is published as
`239630721544.dkr.ecr.us-east-1.amazonaws.com/superset-frontend-assets:6.0.0-bsale.1`).

## [Unreleased]

## [6.0.0-bsale.9] - 2026-12-17

### Added

- **small-multiples**: "X-Axis Sort By" and "X-Axis Sort Ascending" ("Y-Axis"
  with horizontal bars) for a categorical axis, the same controls the bar chart
  has. The axis can be sorted by its own values (numbers inside text in numeric
  order) or by the chart metric or the "Sort query by" measure, such as a
  helper `min(...)` that puts value ranges in order. A measure is computed in a
  second query over all panels, so every panel shows the axis in the same
  order; values that query does not return go last.

## [6.0.0-bsale.8] - 2026-12-16

### Added

- **small-multiples**: "Axis labels on outer panels only", on by default. An
  axis that reads the same in every panel is labelled once: the left one on the
  first column, the bottom one on the lowest panel of each column. The value
  axis keeps its labels on every panel when each panel has its own scale. The
  room for the left labels now follows the longest label instead of a fixed
  56 px, so long category names in horizontal bars are no longer cut; past 35%
  of the width a name ends in an ellipsis, while numbers are never truncated.
  With horizontal bars side by side, a panel with another one to its right no
  longer shows its last value label, which ran into the next panel.

## [6.0.0-bsale.7] - 2026-12-15

### Added

- **small-multiples**: new ECharts chart type "Small Multiples"
  (`echarts_small_multiples`). It draws one small line or bar chart per value
  of a dimension ("Panels by") in a grid, all on the same time axis, so each
  category can be read on its own instead of piled into one chart. The Y range
  is shared by default so panels compare; a toggle lets each panel fit its own
  values. An optional "Series by" dimension splits each panel into several
  series with one shared legend, and their bars can be stacked. Bars can be
  vertical or horizontal, and the value axis can be logarithmic. Panels per row, panel limit, color scheme and
  axis formats are configurable. Superset 6.0 has no equivalent; 6.1 ships
  Matrixify behind a feature flag still marked as in development. The query
  reuses the timeseries `buildQuery` (pivot by the dimension, metric name
  truncated; without the pivot when "Series by" is set, so the chart groups the
  rows itself), so no backend change is needed.

## [6.0.0-bsale.6] - 2026-08-04

### Fixed

- **treemap**: removed the 1px hairline that cut across tiles, splitting a
  single data node in two. `labelProps` carried `borderColor: theme.colorBgBase`
  with `borderWidth: 1`, and on an ECharts label those properties draw a **box
  around the text**, not a stroke on the glyphs — that is
  `textBorderColor`/`textBorderWidth`. Painted with the theme background, the
  box rendered as a hairline: white in light theme, near-black in dark. Because
  it landed on fractional coordinates it moved or disappeared with any layout
  change, which is why it read as a rasterisation artifact and survived every
  attempt to fix it through `borderWidth`, `gapWidth` or the border colour.
  Introduced upstream in Superset 6.0.0 — 4.1.x had no label border and no
  hairline — and reported upstream as
  [apache/superset#36807](https://github.com/apache/superset/issues/36807)
  ("a 1px wide gap around the key and or value text"), still open with no root
  cause identified. Verified by pixel measurement across 5 different treemap
  geometries: every geometry that showed hairlines now shows none, and the tile
  separators are unchanged. Scope is the treemap plugin only; no other chart is
  affected.

## [6.0.0-bsale.5] - 2026-05-21

### Added

- **mixed**: the Mixed Chart now supports **horizontal orientation** via a new
  `Bar orientation` control in the Customize panel (default `Vertical`, no
  regression). When set to `Horizontal`, the category axis moves to the Y side
  and the two value axes are placed as `xAxis[0]` at the bottom (primary
  metric) and `xAxis[1]` at the top (secondary metric), mirroring ECharts'
  standard multi-xAxis convention. The patch wires `isHorizontal` through
  `extractSeries`, `extractShowValueIndexes`, `transformSeries`, `getPadding`,
  and all four annotation transformers (interval/event/formula/timeseries);
  renames `yAxisIndex → xAxisIndex` on series objects (guarded by
  `'yAxisIndex' in s`); fixes the three hardcoded tooltip param indices
  previously commented as "horizontal mode is not supported"; sets
  `dataZoom.yAxisIndex: 0` so zoom follows the category axis; and adjusts
  `label.position` to `'right'` for bar series in horizontal mode. Existing
  `yAxisLabel` / `yAxis2Label` / `yAxisBounds` controls are preserved with
  widened semantics — they always refer to the primary/secondary value axis
  pair regardless of physical orientation, so dashboards using vertical mode
  are unaffected.

## [6.0.0-bsale.4] - 2026-05-21

### Fixed

- **pie**: the donut center total ("Total: X") now recomputes dynamically to
  reflect only currently visible slices. Previously it was computed once at
  transform time and ignored both cross-filter exclusions (`isFiltered`) and
  legend toggles, leading to a static total that misled the viewer when slices
  were hidden. The fix wires `legendState` into `transformProps` (following the
  Gantt/Histogram pattern), guards `totalValue` accumulation with both signals
  (`!isFiltered && legendState[name] !== false`), applies the same guard to the
  "Other" bucket, and registers `legendselectchanged` / `legendselectall` /
  `legendinverseselect` handlers on the chart to push state changes back through
  `onLegendStateChanged`. Also forwards `legendState` to `getLegendProps` so
  `echartOptions.legend.selected` mirrors React state — without this, the base
  `setOption(_, notMerge=true)` re-render wipes ECharts' internal legend state
  on every toggle and a single click was silently undone (users had to click
  twice to hide a slice). Center total now stays consistent with what's
  rendered, on the first click.

## [6.0.0-bsale.3] - 2026-05-11

### Added

- **treemap**: new `Hierarchical color` opt-in control in the "Chart Options"
  panel. When enabled (default OFF — opt-in for backward compatibility), only
  top-level groupby nodes receive a colour from the categorical scheme, and
  deeper nodes inherit their parent's hue. ECharts then varies saturation per
  item using a wider range (`[0.3, 0.9]`) so all segments of the same parent
  visually group together (e.g. every segment under "ALIMENTOS Y BEBIDAS"
  shares the base orange, with larger segments saturated and smaller ones
  pale). Especially useful with 2+ groupby levels — single-level groupby keeps
  the original behaviour.

## [6.0.0-bsale.2] - 2026-05-11

### Added

- **treemap**: hovering a node now shows the percentage relative to the
  **global total** (root of the tree) alongside the existing percentage
  relative to the **parent group**. The tooltip stays compact: the original
  row is unchanged (`metric / value / parent percent`) and a new row labelled
  `% del total` is appended below, aligned in the same column as the parent
  percent. Useful for comparing nested segments across all top-level groups
  (e.g. comparing a segment's weight against the whole dataset rather than
  only against its industry). Validated visually in `bi-staging.bsale.io`
  against the Peruvian active-companies dataset (18 industries, 102
  segments, 1.585 companies).

### Changed

- **build**: `Makefile.bsale build-and-push-staging` now auto-writes
  `staging.auto.tfvars` to the sibling `bsale-bi-staging/terraform/`
  repository after pushing the image (path overridable via the
  `TFVARS_PATH` variable). The companion change in `bsale-bi-staging`
  converted the hardcoded `frontend_tag` in `ec2.tf` to a
  `frontend_assets_tag` Terraform variable, so the staging deploy now
  collapses from "edit source + apply" to:

      make -f Makefile.bsale build-and-push-staging
      cd ../bsale-bi-staging/terraform && terraform apply

  Tags remain immutable (`:feat-<branch>-<sha>`) — trazability is
  preserved, only the manual copy-paste step is automated away.

### Fixed

- **sankey**: `nodeOrder` now pins the rendered node sequence. The previous
  implementation relied on ECharts' `nodeSort` callback, which only ordered
  nodes logically — ECharts' iterative layout subsequently re-arranged them
  visually. The fix pre-sorts `seriesData` JS-side and sets
  `layoutIterations: 0`, forcing the renderer to honour the requested order.
  Tests now assert the rendered data order and the `layoutIterations` flag
  (instead of probing the dropped sort callback).

## [6.0.0-bsale.1] - 2026-05-11

Initial Bsale fork snapshot on top of upstream Apache Superset `6.0.0`.

### Added

- **sankey**: new `nodeOrder` control in the chart's controls panel — allows
  manual ordering of Sankey nodes by typing a comma-separated list of node
  names. Nodes not listed fall to the end. Empty / whitespace-only values
  are treated as "no order applied" for backwards compatibility.
- **drill-detail**: CSV / XLSX download buttons in the "Drill to detail" modal.
  Port of upstream PR
  [#37109](https://github.com/apache/superset/pull/37109) (frontend-only —
  no backend changes required).
- **build**: `Dockerfile.assets` and `Makefile.bsale` for building the
  frontend assets bundle and publishing it to the Bsale ECR repository
  `superset-frontend-assets`. Targets:
  - `make -f Makefile.bsale build-and-push-staging` →
    `:feat-<branch>-<sha>` (consumed by `bsale-bi-staging`).
  - `make -f Makefile.bsale build-and-push-prod` →
    `:6.0.0-bsale.<N>` (consumed by `data-bi-platform`).

### Fixed

- **dockerfile**: install `zstd` in the builder stage. Required because the
  base image pulled from ECR is compressed with zstd, and decompression fails
  without the tool present.

[Unreleased]: https://github.com/Bsale-IO/superset/compare/6.0.0-bsale.6...HEAD
[6.0.0-bsale.6]: https://github.com/Bsale-IO/superset/releases/tag/6.0.0-bsale.6
[6.0.0-bsale.3]: https://github.com/aobispo-bsale/superset/releases/tag/6.0.0-bsale.3
[6.0.0-bsale.2]: https://github.com/aobispo-bsale/superset/releases/tag/6.0.0-bsale.2
[6.0.0-bsale.1]: https://github.com/aobispo-bsale/superset/releases/tag/6.0.0-bsale.1
