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
  GenericDataType,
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

const PANEL_TITLE_HEIGHT = 24;
const PANEL_PADDING = { left: 56, right: 16, bottom: 28 };

type Panel = { name: string; column: string };

function panelsOf(
  data: DataRecord[],
  xAxisLabel: string,
  metricLabel: string,
): Panel[] {
  if (data.length === 0) return [];
  const prefix = `${metricLabel}, `;
  return Object.keys(data[0])
    .filter(column => column !== xAxisLabel)
    .map(column => ({
      column,
      name: column.startsWith(prefix) ? column.slice(prefix.length) : column,
    }));
}

function valueRange(data: DataRecord[], panels: Panel[]) {
  const values = data.flatMap(row =>
    panels
      .map(({ column }) => row[column])
      .filter((value): value is number => typeof value === 'number'),
  );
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
    yAxisFormat,
    xAxisTimeFormat,
    orientation,
  } = { ...DEFAULT_FORM_DATA, ...formData };
  const { data = [], colnames = [], coltypes = [] } = queriesData[0] ?? {};

  const xAxisLabel = getXAxisLabel(rawFormData) ?? '__timestamp';
  const metricLabel = rawFormData.metric
    ? getMetricLabel(rawFormData.metric)
    : '';
  const panels = panelsOf(data, xAxisLabel, metricLabel);
  const isTemporal =
    coltypes[colnames.indexOf(xAxisLabel)] === GenericDataType.Temporal;

  const columns = Math.max(1, Math.min(nColumns || 1, panels.length || 1));
  const rows = Math.ceil(panels.length / columns);
  const cellWidth = width / columns;
  const cellHeight = rows ? height / rows : height;

  const range = sharedYAxis ? valueRange(data, panels) : undefined;
  const sharedMin =
    range && seriesType === 'bar' ? Math.min(0, range.min) : range?.min;

  const colorFn = CategoricalColorNamespace.getScale(colorScheme);
  const yFormatter = getNumberFormatter(yAxisFormat);
  const xFormatter = getXAxisFormatter(xAxisTimeFormat);
  const categories = data.map(row => row[xAxisLabel]);

  const layout = panels.map((_, index) => {
    const left = (index % columns) * cellWidth;
    const top = Math.floor(index / columns) * cellHeight;
    return { left, top };
  });

  // Horizontal bars swap the axes, like the timeseries bar chart does.
  const isHorizontal =
    seriesType === 'bar' && orientation === OrientationType.Horizontal;
  const point = (x: unknown, value: unknown) =>
    isHorizontal ? [value, x] : [x, value];
  const dimensionAxes = panels.map((_, index) => ({
    gridIndex: index,
    type: isTemporal ? 'time' : 'category',
    ...(isTemporal ? {} : { data: categories }),
    axisLabel: {
      hideOverlap: true,
      ...(isTemporal && xFormatter ? { formatter: xFormatter } : {}),
    },
  }));
  const valueAxes = panels.map((_, index) => ({
    gridIndex: index,
    type: 'value',
    scale: !sharedYAxis && seriesType === 'line',
    min: sharedMin,
    max: range?.max,
    axisLabel: { formatter: yFormatter },
  }));

  const echartOptions: EChartsCoreOption = {
    animation: false,
    useUTC: true,
    legend: { show: false },
    title: panels.map(({ name }, index) => ({
      text: name,
      left: layout[index].left + PANEL_PADDING.left,
      top: layout[index].top,
      textStyle: {
        fontSize: theme.fontSizeSM,
        fontWeight: theme.fontWeightStrong,
        color: theme.colorText,
      },
    })),
    grid: panels.map((_, index) => ({
      left: layout[index].left + PANEL_PADDING.left,
      top: layout[index].top + PANEL_TITLE_HEIGHT,
      width: cellWidth - PANEL_PADDING.left - PANEL_PADDING.right,
      height: cellHeight - PANEL_TITLE_HEIGHT - PANEL_PADDING.bottom,
    })),
    xAxis: isHorizontal ? valueAxes : dimensionAxes,
    yAxis: isHorizontal ? dimensionAxes : valueAxes,
    series: panels.map(({ name, column }, index) => ({
      name,
      type: seriesType,
      xAxisIndex: index,
      yAxisIndex: index,
      showSymbol: false,
      connectNulls: false,
      color: colorFn(name, rawFormData.slice_id),
      data: data.map(row =>
        isTemporal
          ? point(row[xAxisLabel], row[column] ?? null)
          : (row[column] ?? null),
      ),
    })),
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
