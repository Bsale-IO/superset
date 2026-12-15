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
import { ChartProps, GenericDataType, supersetTheme } from '@superset-ui/core';
import transformProps from '../../src/SmallMultiples/transformProps';
import { EchartsSmallMultiplesChartProps } from '../../src/SmallMultiples/types';

const T1 = 1704067200000; // 2024-01-01
const T2 = 1706745600000; // 2024-02-01

function makeProps(
  formData: Record<string, unknown> = {},
  data: Record<string, unknown>[] = [
    { ds: T1, a: 10, b: 400, c: -5 },
    { ds: T2, a: 20, b: null, c: 15 },
  ],
) {
  const colnames = data.length ? Object.keys(data[0]) : ['ds'];
  return new ChartProps({
    formData: {
      datasource: '5__table',
      viz_type: 'echarts_small_multiples',
      x_axis: 'ds',
      metric: 'sum__num',
      groupby: ['country'],
      ...formData,
    },
    width: 900,
    height: 600,
    queriesData: [
      {
        data,
        colnames,
        coltypes: colnames.map(name =>
          name === 'ds' ? GenericDataType.Temporal : GenericDataType.Numeric,
        ),
      },
    ],
    theme: supersetTheme,
  }) as unknown as EchartsSmallMultiplesChartProps;
}

function options(props: EchartsSmallMultiplesChartProps) {
  return transformProps(props).echartOptions as Record<string, any>;
}

describe('SmallMultiples transformProps', () => {
  it('draws one panel per category value, each on its own axes', () => {
    const { grid, xAxis, yAxis, series, title } = options(makeProps());
    expect(grid).toHaveLength(3);
    expect(xAxis).toHaveLength(3);
    expect(yAxis).toHaveLength(3);
    expect(series.map((s: any) => s.name)).toEqual(['a', 'b', 'c']);
    series.forEach((s: any, i: number) => {
      expect(s.xAxisIndex).toBe(i);
      expect(s.yAxisIndex).toBe(i);
    });
    expect(title.map((t: any) => t.text)).toEqual(['a', 'b', 'c']);
  });

  it('keeps each value on its time point and leaves nulls as gaps', () => {
    const { series, xAxis } = options(makeProps());
    expect(xAxis[0].type).toBe('time');
    expect(series[0].data).toEqual([
      [T1, 10],
      [T2, 20],
    ]);
    expect(series[1].data).toEqual([
      [T1, 400],
      [T2, null],
    ]);
  });

  it('lays panels out in rows of the configured number of columns', () => {
    const { grid } = options(makeProps({ n_columns: 2 }));
    expect(grid[0].top).toBe(grid[1].top);
    expect(grid[2].top).toBeGreaterThan(grid[0].top);
    expect(grid[2].left).toBe(grid[0].left);
    expect(grid[1].left).toBeGreaterThan(grid[0].left);
  });

  it('shares the y range across panels by default so they can be compared', () => {
    const { yAxis } = options(makeProps());
    yAxis.forEach((axis: any) => {
      expect(axis.min).toBe(-5);
      expect(axis.max).toBe(400);
    });
  });

  it('lets each panel scale on its own when the shared y axis is off', () => {
    const { yAxis } = options(makeProps({ shared_y_axis: false }));
    yAxis.forEach((axis: any) => {
      expect(axis.min).toBeUndefined();
      expect(axis.max).toBeUndefined();
    });
  });

  it('starts a shared bar range at zero', () => {
    const { yAxis, series } = options(
      makeProps({ series_type: 'bar' }, [
        { ds: T1, a: 10, b: 30 },
        { ds: T2, a: 20, b: 40 },
      ]),
    );
    expect(series.every((s: any) => s.type === 'bar')).toBe(true);
    expect(yAxis[0].min).toBe(0);
    expect(yAxis[0].max).toBe(40);
  });

  it('draws lines by default', () => {
    const { series } = options(makeProps());
    expect(series.every((s: any) => s.type === 'line')).toBe(true);
  });

  it('names a panel by its category even when the metric name is kept', () => {
    const { title } = options(
      makeProps({}, [{ ds: T1, 'sum__num, Chile': 1, 'sum__num, Peru': 2 }]),
    );
    expect(title.map((t: any) => t.text)).toEqual(['Chile', 'Peru']);
  });

  it('uses a category axis when the x axis is not temporal', () => {
    const props = makeProps({ x_axis: 'month' }, [
      { month: 'Jan', a: 1 },
      { month: 'Feb', a: 2 },
    ]);
    props.queriesData[0].coltypes = [
      GenericDataType.String,
      GenericDataType.Numeric,
    ];
    const { xAxis, series } = options(props);
    expect(xAxis[0].type).toBe('category');
    expect(xAxis[0].data).toEqual(['Jan', 'Feb']);
    expect(series[0].data).toEqual([1, 2]);
  });

  it('hides the legend, since every panel already shows its category as title', () => {
    expect(options(makeProps()).legend).toEqual({ show: false });
  });

  it('reads timestamps in UTC so a month does not shift into the previous day', () => {
    expect(options(makeProps()).useUTC).toBe(true);
  });

  it('lets the time axis pick its own labels with the smart date format', () => {
    const { xAxis } = options(makeProps());
    expect(xAxis[0].axisLabel.formatter).toBeUndefined();
  });

  it('applies an explicit time format to the x axis labels', () => {
    const { xAxis } = options(makeProps({ x_axis_time_format: '%Y-%m' }));
    expect(xAxis[0].axisLabel.formatter(T1)).toBe('2024-01');
  });

  it('lays bars horizontally, with time on the vertical axis and the shared range on the horizontal one', () => {
    const { xAxis, yAxis, series } = options(
      makeProps({ series_type: 'bar', orientation: 'horizontal' }),
    );
    expect(yAxis[0].type).toBe('time');
    expect(xAxis[0].type).toBe('value');
    xAxis.forEach((axis: any) => {
      expect(axis.min).toBe(-5);
      expect(axis.max).toBe(400);
    });
    expect(series[0].data).toEqual([
      [10, T1],
      [20, T2],
    ]);
  });

  it('keeps horizontal category bars aligned to their category', () => {
    const props = makeProps(
      { x_axis: 'month', series_type: 'bar', orientation: 'horizontal' },
      [
        { month: 'Jan', a: 1 },
        { month: 'Feb', a: 2 },
      ],
    );
    props.queriesData[0].coltypes = [
      GenericDataType.String,
      GenericDataType.Numeric,
    ];
    const { xAxis, yAxis, series } = options(props);
    expect(yAxis[0]).toEqual(
      expect.objectContaining({ type: 'category', data: ['Jan', 'Feb'] }),
    );
    expect(xAxis[0].type).toBe('value');
    expect(series[0].data).toEqual([1, 2]);
  });

  it('keeps bars vertical by default', () => {
    const { xAxis, yAxis } = options(makeProps({ series_type: 'bar' }));
    expect(xAxis[0].type).toBe('time');
    expect(yAxis[0].type).toBe('value');
  });

  it('ignores the bar orientation for lines', () => {
    const { xAxis, yAxis } = options(
      makeProps({ series_type: 'line', orientation: 'horizontal' }),
    );
    expect(xAxis[0].type).toBe('time');
    expect(yAxis[0].type).toBe('value');
  });

  it('switches the value axis to a logarithmic scale', () => {
    const { yAxis } = options(makeProps({ log_axis: true }));
    expect(yAxis.every((axis: any) => axis.type === 'log')).toBe(true);
  });

  it('starts a shared logarithmic range at the smallest positive value and leaves non-positive values as gaps', () => {
    const { yAxis, series } = options(makeProps({ log_axis: true }));
    expect(yAxis[0].min).toBe(10);
    expect(yAxis[0].max).toBe(400);
    expect(series[2].data).toEqual([
      [T1, null],
      [T2, 15],
    ]);
  });

  it('does not stack the single series of each panel without Series by', () => {
    const { series } = options(makeProps({ series_type: 'bar', stack: true }));
    expect(series.every((s: any) => s.stack === undefined)).toBe(true);
  });

  it('renders nothing without data instead of failing', () => {
    const { grid, series } = options(makeProps({}, []));
    expect(grid).toEqual([]);
    expect(series).toEqual([]);
  });
});

describe('SmallMultiples transformProps with series inside each panel', () => {
  const rows = [
    { ds: T1, country: 'Chile', type: 'Store', count: 5 },
    { ds: T1, country: 'Chile', type: 'Marketplace', count: 2 },
    { ds: T2, country: 'Chile', type: 'Store', count: 7 },
    { ds: T1, country: 'Peru', type: 'Store', count: 1 },
    { ds: T2, country: 'Peru', type: 'Store', count: 30 },
    { ds: T2, country: 'Hogar, Deco', type: 'Store', count: 3 },
  ];
  const props = (extra: Record<string, unknown> = {}) =>
    makeProps(
      { metric: 'count', groupby: ['country'], series_by: 'type', ...extra },
      rows,
    );

  it('draws one panel per value of the panel dimension, even with commas in it', () => {
    const { title, grid } = options(props());
    expect(title.map((t: any) => t.text)).toEqual([
      'Chile',
      'Hogar, Deco',
      'Peru',
    ]);
    expect(grid).toHaveLength(3);
  });

  it('draws one series per value of the series dimension inside its panel', () => {
    const { series } = options(props());
    expect(
      series.map((s: any) => [s.xAxisIndex, s.yAxisIndex, s.name]),
    ).toEqual([
      [0, 0, 'Marketplace'],
      [0, 0, 'Store'],
      [1, 1, 'Store'],
      [2, 2, 'Store'],
    ]);
  });

  it('aligns each series on the shared time points and leaves missing ones as gaps', () => {
    const { series } = options(props());
    expect(series[0].data).toEqual([
      [T1, 2],
      [T2, null],
    ]);
    expect(series[1].data).toEqual([
      [T1, 5],
      [T2, 7],
    ]);
  });

  it('gives a series the same color in every panel', () => {
    const { series } = options(props());
    const store = series.filter((s: any) => s.name === 'Store');
    expect(new Set(store.map((s: any) => s.color)).size).toBe(1);
    expect(series[0].color).not.toBe(series[1].color);
  });

  it('shows one legend with the series names and keeps the panels below it', () => {
    const { legend, title, grid } = options(props());
    expect(legend).toEqual(
      expect.objectContaining({ show: true, data: ['Marketplace', 'Store'] }),
    );
    expect(title[0].top).toBeGreaterThan(0);
    expect(grid[0].top).toBeGreaterThan(title[0].top);
  });

  it('orders numeric x values, decimals and negatives included, by value', () => {
    const props = makeProps(
      { metric: 'count', groupby: ['country'], series_by: 'type' },
      [
        { x: 1.5, country: 'Chile', type: 'Store', count: 1 },
        { x: -10, country: 'Chile', type: 'Store', count: 2 },
        { x: 1.25, country: 'Chile', type: 'Store', count: 3 },
        { x: -3, country: 'Chile', type: 'Store', count: 4 },
      ],
    );
    props.formData.xAxis = 'x';
    (props as any).rawFormData.x_axis = 'x';
    props.queriesData[0].coltypes = [
      GenericDataType.Numeric,
      GenericDataType.String,
      GenericDataType.String,
      GenericDataType.Numeric,
    ];
    const { xAxis, series } = options(props);
    expect(xAxis[0].data).toEqual([-10, -3, 1.25, 1.5]);
    expect(series[0].data).toEqual([2, 4, 3, 1]);
  });

  it('orders panel and series names naturally, numbers by value and ignoring case', () => {
    const { title, series } = options(
      makeProps({ metric: 'count', groupby: ['country'], series_by: 'type' }, [
        { ds: T1, country: '10', type: 'beta', count: 1 },
        { ds: T1, country: '2', type: 'Alpha', count: 1 },
      ]),
    );
    expect(title.map((t: any) => t.text)).toEqual(['2', '10']);
    expect(series.map((s: any) => s.name)).toEqual(['Alpha', 'beta']);
  });

  it('stacks the bars of each panel, never across panels', () => {
    const { series } = options(props({ series_type: 'bar', stack: true }));
    expect(series.map((s: any) => s.stack)).toEqual([
      'panel-0',
      'panel-0',
      'panel-1',
      'panel-2',
    ]);
  });

  it('shares the range of the stacked totals, not of each series alone', () => {
    const { yAxis } = options(
      makeProps(
        {
          metric: 'count',
          groupby: ['country'],
          series_by: 'type',
          series_type: 'bar',
          stack: true,
        },
        [
          { ds: T1, country: 'Chile', type: 'Store', count: 20 },
          { ds: T1, country: 'Chile', type: 'Marketplace', count: 15 },
          { ds: T1, country: 'Peru', type: 'Store', count: -4 },
          { ds: T1, country: 'Peru', type: 'Marketplace', count: -6 },
        ],
      ),
    );
    yAxis.forEach((axis: any) => {
      expect(axis.min).toBe(-10);
      expect(axis.max).toBe(35);
    });
  });

  it('does not stack lines, nor bars unless asked', () => {
    expect(
      options(props({ series_type: 'line', stack: true })).series[0].stack,
    ).toBeUndefined();
    expect(
      options(props({ series_type: 'bar' })).series[0].stack,
    ).toBeUndefined();
  });

  it('shares the value range across every series of every panel', () => {
    const { yAxis } = options(props());
    yAxis.forEach((axis: any) => {
      expect(axis.min).toBe(1);
      expect(axis.max).toBe(30);
    });
  });
});
