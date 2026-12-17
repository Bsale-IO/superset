/**
 * Licensed to the Apache Software Foundation (ASF) under one
 * or more contributor license agreements.  See the NOTICE file
 * distributed with this work for additional information
 * regarding copyright ownership.  The ASF licenses this file
 * to you under the Apache License, Version 2.0 (the
 * "License"); you may not use this file except in compliance
 * with the License.  You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing,
 * software distributed under the License is distributed on an
 * "AS IS" BASIS, WITHOUT WARRANTIES OR CONDITIONS OF ANY
 * KIND, either express or implied.  See the License for the
 * specific language governing permissions and limitations
 * under the License.
 */
import {
  CategoricalColorNamespace,
  DataRecord,
  DataRecordValue,
  ensureIsArray,
  GenericDataType,
  getColumnLabel,
  getMetricLabel,
  getNumberFormatter,
  getXAxisLabel,
} from '@superset-ui/core';
import type { EChartsCoreOption } from 'echarts/core';
import {
  DEFAULT_FORM_DATA,
  EchartsSmallMultiplesChartProps,
  SmallMultiplesTransformedProps,
} from './types';
import { OrientationType } from '../Timeseries/types';
import { getXAxisFormatter } from '../utils/formatters';
import { NULL_STRING } from '../constants';

const PANEL_TITLE_HEIGHT = 24;
const LEGEND_HEIGHT = 28;
const PANEL_GAP = 16;
const BOTTOM_LABEL_HEIGHT = 20;
const INNER_ROW_GAP = 8;
// Rough width of a label character at the 12 px axis font, to size the room
// for the left labels without measuring text in the browser. Uppercase is
// wider, and category names here are often uppercase.
const LABEL_CHAR_WIDTH = 6.5;
const LABEL_UPPER_CHAR_WIDTH = 8;
const textWidth = (text: string) =>
  [...text].reduce(
    (sum, char) =>
      sum +
      (char !== char.toLowerCase() ? LABEL_UPPER_CHAR_WIDTH : LABEL_CHAR_WIDTH),
    0,
  );
const LABEL_MARGIN = 12;
const MIN_LABEL_WIDTH = 32;
const MAX_LABEL_SHARE = 0.35;

type Series = { name: string; values: (number | null)[] };
type Panel = { name: string; series: Series[] };

const label = (value: DataRecordValue) =>
  value === null || value === undefined ? NULL_STRING : String(value);
const ascending = (a: DataRecordValue, b: DataRecordValue) =>
  typeof a === 'number' && typeof b === 'number'
    ? a - b
    : String(a ?? '').localeCompare(String(b ?? ''), undefined, {
        numeric: true,
        sensitivity: 'base',
      });
const numeric = (value: DataRecordValue) =>
  typeof value === 'number' ? value : null;

/** Pivoted rows: every column but the x axis is one panel with one series. */
function pivotedPanels(
  data: DataRecord[],
  xAxisLabel: string,
  metricLabel: string,
): Panel[] {
  if (data.length === 0) return [];
  const prefix = `${metricLabel}, `;
  return Object.keys(data[0])
    .filter(column => column !== xAxisLabel)
    .map(column => {
      const name = column.startsWith(prefix)
        ? column.slice(prefix.length)
        : column;
      return {
        name,
        series: [{ name, values: data.map(row => numeric(row[column])) }],
      };
    });
}

/**
 * Plain rows of time, panel, series and value: grouped here into one panel
 * per panel value and, inside it, one series per series value, every series
 * aligned on the same x points so a missing point is a gap, not a shift.
 */
function groupedPanels(
  data: DataRecord[],
  xValues: DataRecordValue[],
  columns: { x: string; panel: string; series: string; metric: string },
): Panel[] {
  const position = new Map(xValues.map((x, index) => [x, index]));
  const byPanel = new Map<string, Map<string, (number | null)[]>>();
  data.forEach(row => {
    const panel = label(row[columns.panel]);
    const series = label(row[columns.series]);
    if (!byPanel.has(panel)) byPanel.set(panel, new Map());
    const panelSeries = byPanel.get(panel)!;
    if (!panelSeries.has(series)) {
      panelSeries.set(series, new Array(xValues.length).fill(null));
    }
    panelSeries.get(series)![position.get(row[columns.x])!] = numeric(
      row[columns.metric],
    );
  });
  return [...byPanel.keys()].sort(ascending).map(name => ({
    name,
    series: [...byPanel.get(name)!.keys()].sort(ascending).map(series => ({
      name: series,
      values: byPanel.get(name)!.get(series)!,
    })),
  }));
}

/**
 * Stacked bars reach the sum of their series, positives and negatives
 * apart, as ECharts stacks them: those sums are what the range must hold.
 */
function stackedTotals(panel: Panel): number[] {
  return panel.series[0].values.flatMap((_, i) => {
    const values = panel.series.map(series => series.values[i] ?? 0);
    return [
      values.filter(v => v > 0).reduce((sum, v) => sum + v, 0),
      values.filter(v => v < 0).reduce((sum, v) => sum + v, 0),
    ];
  });
}

function valueRange(panels: Panel[], logAxis: boolean, stacked: boolean) {
  const values = panels
    .flatMap(panel =>
      stacked
        ? stackedTotals(panel)
        : panel.series.flatMap(series => series.values),
    )
    .filter((value): value is number => value !== null)
    .filter(value => !logAxis || value > 0);
  return values.length
    ? { min: Math.min(...values), max: Math.max(...values) }
    : undefined;
}

export default function transformProps(
  chartProps: EchartsSmallMultiplesChartProps,
): SmallMultiplesTransformedProps {
  const { width, height, formData, rawFormData, queriesData, theme } =
    chartProps;
  const {
    colorScheme,
    seriesType,
    nColumns,
    sharedYAxis,
    logAxis,
    stack,
    outerAxisLabels,
    yAxisFormat,
    xAxisTimeFormat,
    orientation,
  } = { ...DEFAULT_FORM_DATA, ...formData };
  const { data = [], colnames = [], coltypes = [] } = queriesData[0] ?? {};

  const xAxisLabel = getXAxisLabel(rawFormData) ?? '__timestamp';
  const metricLabel = rawFormData.metric
    ? getMetricLabel(rawFormData.metric)
    : '';
  const isTemporal =
    coltypes[colnames.indexOf(xAxisLabel)] === GenericDataType.Temporal;
  const [seriesBy] = ensureIsArray(rawFormData.series_by);
  const [panelBy] = ensureIsArray(rawFormData.groupby);
  const hasSeries = Boolean(seriesBy && panelBy);

  /*
   * "X-Axis Sort By" orders a categorical axis the same way in every panel:
   * by the axis values themselves, or by a measure from the sort query.
   * Values the sort query did not return go last.
   */
  const sortBy = isTemporal ? undefined : rawFormData.x_axis_sort;
  const sortSign = rawFormData.x_axis_sort_asc === false ? -1 : 1;
  const sortRank = new Map(
    (queriesData[1]?.data ?? []).map(row => [
      row[xAxisLabel],
      row[String(sortBy)],
    ]),
  );
  const byAxisSort = (a: DataRecordValue, b: DataRecordValue) => {
    if (sortBy === xAxisLabel) return sortSign * ascending(a, b);
    const [rankA, rankB] = [sortRank.get(a), sortRank.get(b)];
    if (rankA === undefined || rankA === null) return rankB == null ? 0 : 1;
    if (rankB === undefined || rankB === null) return -1;
    return sortSign * ascending(rankA, rankB);
  };
  const sortsAxis =
    Boolean(sortBy) && (sortBy === xAxisLabel || sortRank.size > 0);

  const xValues = hasSeries
    ? [...new Set(data.map(row => row[xAxisLabel]))].sort(
        sortsAxis ? byAxisSort : ascending,
      )
    : data.map(row => row[xAxisLabel]);
  if (sortsAxis && !hasSeries) xValues.sort(byAxisSort);
  const rowOrder = new Map(xValues.map((x, index) => [x, index]));
  const builtPanels = hasSeries
    ? groupedPanels(data, xValues, {
        x: xAxisLabel,
        panel: getColumnLabel(panelBy),
        series: getColumnLabel(seriesBy),
        metric: metricLabel,
      })
    : pivotedPanels(
        sortsAxis
          ? [...data].sort(
              (a, b) =>
                (rowOrder.get(a[xAxisLabel]) ?? 0) -
                (rowOrder.get(b[xAxisLabel]) ?? 0),
            )
          : data,
        xAxisLabel,
        metricLabel,
      );
  // A logarithmic axis cannot place zero or negative values: leave them as gaps.
  const panels = logAxis
    ? builtPanels.map(panel => ({
        ...panel,
        series: panel.series.map(series => ({
          ...series,
          values: series.values.map(value =>
            value !== null && value <= 0 ? null : value,
          ),
        })),
      }))
    : builtPanels;

  const isStacked = Boolean(stack) && seriesType === 'bar' && hasSeries;
  const legendHeight = hasSeries ? LEGEND_HEIGHT : 0;
  const columns = Math.max(1, Math.min(nColumns || 1, panels.length || 1));
  const rows = Math.ceil(panels.length / columns);

  const range = sharedYAxis
    ? valueRange(panels, logAxis, isStacked)
    : undefined;
  const sharedMin =
    range && seriesType === 'bar' && !logAxis
      ? Math.min(0, range.min)
      : range?.min;

  const colorFn = CategoricalColorNamespace.getScale(colorScheme);
  const yFormatter = getNumberFormatter(yAxisFormat);
  const xFormatter = getXAxisFormatter(xAxisTimeFormat);

  // Horizontal bars swap the axes, like the timeseries bar chart does.
  const isHorizontal =
    seriesType === 'bar' && orientation === OrientationType.Horizontal;
  const point = (x: unknown, value: unknown) =>
    isHorizontal ? [value, x] : [x, value];

  /*
   * An axis that reads the same in every panel is labelled once: the left
   * one on the first column, the bottom one on the lowest panel of each
   * column. The category or time axis always reads the same; the value axis
   * only when the range is shared.
   */
  const leftIsShared = isHorizontal || Boolean(sharedYAxis);
  const bottomIsShared = !isHorizontal || Boolean(sharedYAxis);
  const hideInnerLeft = Boolean(outerAxisLabels) && leftIsShared;
  const hideInnerBottom = Boolean(outerAxisLabels) && bottomIsShared;
  const showsLeft = (index: number) => !hideInnerLeft || index % columns === 0;
  const showsBottom = (index: number) =>
    !hideInnerBottom || index + columns >= panels.length;

  // Only the widest labels matter: the axis ends, not every data point.
  const valueExtremes = () => {
    const values = panels
      .flatMap(panel =>
        isStacked
          ? stackedTotals(panel)
          : panel.series.flatMap(series => series.values),
      )
      .filter((value): value is number => value !== null);
    if (values.length === 0) return [];
    const ends = values.reduce(
      ([min, max], value) => [Math.min(min, value), Math.max(max, value)],
      [Infinity, -Infinity],
    );
    return [...ends, ...(seriesType === 'bar' ? [0] : [])].map(value =>
      yFormatter(value),
    );
  };
  const dimensionLabels = () => {
    if (!isTemporal) return xValues.map(label);
    const ends = [xValues[0], xValues[xValues.length - 1]];
    return xFormatter
      ? ends.map(value => String(xFormatter(value as number)))
      : ['0000-00'];
  };
  const leftLabels = isHorizontal ? dimensionLabels() : valueExtremes();
  const cellWidth = width / columns;
  const widestLabel = leftLabels.reduce(
    (widest, text) => Math.max(widest, textWidth(text)),
    0,
  );
  const labelWidth = Math.round(
    Math.max(
      MIN_LABEL_WIDTH,
      Math.min(
        widestLabel + LABEL_MARGIN,
        (hideInnerLeft ? width : cellWidth) * MAX_LABEL_SHARE,
      ),
    ),
  );
  const plotWidth = hideInnerLeft
    ? (width - labelWidth - columns * PANEL_GAP) / columns
    : cellWidth - labelWidth - PANEL_GAP;
  const rowHeight =
    (height - legendHeight - (hideInnerBottom ? BOTTOM_LABEL_HEIGHT : 0)) /
    Math.max(rows, 1);
  const plotHeight =
    rowHeight -
    PANEL_TITLE_HEIGHT -
    (hideInnerBottom ? INNER_ROW_GAP : BOTTOM_LABEL_HEIGHT + INNER_ROW_GAP);
  const layout = panels.map((_, index) => {
    const column = index % columns;
    return {
      left: hideInnerLeft
        ? labelWidth + column * (plotWidth + PANEL_GAP)
        : column * cellWidth + labelWidth,
      top: legendHeight + Math.floor(index / columns) * rowHeight,
    };
  });

  const dimensionAxes = panels.map((_, index) => ({
    gridIndex: index,
    type: isTemporal ? 'time' : 'category',
    ...(isTemporal ? {} : { data: xValues }),
    axisLabel: {
      hideOverlap: true,
      ...(isTemporal && xFormatter ? { formatter: xFormatter } : {}),
    },
  }));
  const valueAxes = panels.map((_, index) => ({
    gridIndex: index,
    type: logAxis ? 'log' : 'value',
    scale: !sharedYAxis && seriesType === 'line',
    min: sharedMin,
    max: range?.max,
    axisLabel: { formatter: yFormatter },
  }));
  // Category names past the room are cut with an ellipsis; a number never
  // is, since a truncated value reads as a different value.
  const leftAxes = (isHorizontal ? dimensionAxes : valueAxes).map(
    (axis, index) => ({
      ...axis,
      axisLabel: {
        ...axis.axisLabel,
        show: showsLeft(index),
        ...(isHorizontal
          ? { width: labelWidth - LABEL_MARGIN / 2, overflow: 'truncate' }
          : {}),
      },
    }),
  );
  const bottomAxes = (isHorizontal ? valueAxes : dimensionAxes).map(
    (axis, index) => ({
      ...axis,
      axisLabel: {
        ...axis.axisLabel,
        show: showsBottom(index),
        // Side by side, the last value label of a panel runs into the first
        // one of the next panel.
        ...(isHorizontal && hideInnerLeft && index % columns !== columns - 1
          ? { showMaxLabel: false }
          : {}),
      },
    }),
  );
  const seriesNames = [
    ...new Set(panels.flatMap(panel => panel.series.map(s => s.name))),
  ];

  const echartOptions: EChartsCoreOption = {
    animation: false,
    useUTC: true,
    legend: hasSeries
      ? { show: true, top: 0, type: 'scroll', data: seriesNames }
      : { show: false },
    title: panels.map(({ name }, index) => ({
      text: name,
      left: layout[index].left,
      top: layout[index].top,
      textStyle: {
        fontSize: theme.fontSizeSM,
        fontWeight: theme.fontWeightStrong,
        color: theme.colorText,
      },
    })),
    grid: panels.map((_, index) => ({
      left: layout[index].left,
      top: layout[index].top + PANEL_TITLE_HEIGHT,
      width: plotWidth,
      height: plotHeight,
    })),
    xAxis: bottomAxes,
    yAxis: leftAxes,
    series: panels.flatMap((panel, index) =>
      panel.series.map(({ name, values }) => ({
        name,
        type: seriesType,
        xAxisIndex: index,
        yAxisIndex: index,
        stack: isStacked ? `panel-${index}` : undefined,
        showSymbol: false,
        connectNulls: false,
        color: colorFn(name, rawFormData.slice_id),
        data: values.map((value, i) =>
          isTemporal ? point(xValues[i], value) : value,
        ),
      })),
    ),
    tooltip: {
      trigger: 'axis',
      valueFormatter: (value: number) => yFormatter(value),
    },
  };

  return {
    formData,
    width,
    height,
    echartOptions,
    refs: {},
  };
}
