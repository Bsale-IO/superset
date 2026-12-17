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

describe('SmallMultiples transformProps axis labels on outer panels', () => {
  const T3 = 1709251200000; // 2024-03-01
  const five = [
    { ds: T1, a: 1, b: 2, c: 3, d: 4, e: 5 },
    { ds: T2, a: 6, b: 7, c: 8, d: 9, e: 10 },
    { ds: T3, a: 2, b: 3, c: 4, d: 5, e: 6 },
  ];
  const shown = (axis: any) => axis.axisLabel?.show !== false;

  it('labels the left axis only on the first column and the bottom axis only on the lowest panel of each column', () => {
    const { xAxis, yAxis } = options(makeProps({ n_columns: 3 }, five));
    // 5 panels in 3 columns: 0 1 2 / 3 4
    expect(yAxis.map(shown)).toEqual([true, false, false, true, false]);
    expect(xAxis.map(shown)).toEqual([false, false, true, true, true]);
  });

  it('keeps the value labels on every panel when each panel has its own scale', () => {
    const { xAxis, yAxis } = options(
      makeProps({ n_columns: 3, shared_y_axis: false }, five),
    );
    expect(yAxis.every(shown)).toBe(true);
    expect(xAxis.map(shown)).toEqual([false, false, true, true, true]);
  });

  it('never truncates value labels, even in narrow panels', () => {
    const many = Array.from({ length: 3 }, (_, i) =>
      Object.fromEntries([
        ['ds', [T1, T2, T3][i]],
        ...Array.from({ length: 8 }, (__, p) => [`p${p}`, -12500 + p]),
      ]),
    );
    const { yAxis } = options(
      makeProps(
        { n_columns: 8, shared_y_axis: false, y_axis_format: '.3s' },
        many,
      ),
    );
    yAxis.forEach((axis: any) => {
      expect(axis.axisLabel.overflow).toBeUndefined();
      expect(axis.axisLabel.width).toBeUndefined();
    });
  });

  it('keeps the plots inside the chart, the last row ending above the bottom labels', () => {
    const { grid } = options(makeProps({ n_columns: 3 }, five));
    const right = Math.max(...grid.map((g: any) => g.left + g.width));
    const bottom = Math.max(...grid.map((g: any) => g.top + g.height));
    expect(right).toBeCloseTo(900 - 16);
    expect(bottom).toBeCloseTo(600 - 28);
    expect(new Set(grid.map((g: any) => Math.round(g.width))).size).toBe(1);
    expect(new Set(grid.map((g: any) => Math.round(g.height))).size).toBe(1);
  });

  it('labels every panel when the option is off, as before', () => {
    const { xAxis, yAxis } = options(
      makeProps({ n_columns: 3, outer_axis_labels: false }, five),
    );
    expect(yAxis.every(shown)).toBe(true);
    expect(xAxis.every(shown)).toBe(true);
  });

  describe('horizontal category bars with long labels', () => {
    const rows = [
      { industry: 'TECNOLOGIA Y ELECTRONICA', t1: 10, t2: 20, t3: 30, t4: 40 },
      { industry: 'AGRO Y CULTIVO', t1: 5, t2: 6, t3: 7, t4: 8 },
    ];
    const horizontal = (extra: Record<string, unknown> = {}) => {
      const props = makeProps(
        {
          x_axis: 'industry',
          series_type: 'bar',
          orientation: 'horizontal',
          n_columns: 4,
          ...extra,
        },
        rows,
      );
      props.queriesData[0].coltypes = [
        GenericDataType.String,
        ...Array(4).fill(GenericDataType.Numeric),
      ];
      return options(props);
    };

    it('drops the last value label only where a panel to the right could run into it', () => {
      const { xAxis } = horizontal();
      expect(xAxis.map((axis: any) => axis.axisLabel.showMaxLabel)).toEqual([
        false,
        false,
        false,
        undefined,
      ]);
      const off = horizontal({ outer_axis_labels: false });
      expect(
        off.xAxis.every(
          (axis: any) => axis.axisLabel.showMaxLabel === undefined,
        ),
      ).toBe(true);
    });

    it('shows the category names once, on the first column', () => {
      const { yAxis } = horizontal();
      expect(yAxis.map(shown)).toEqual([true, false, false, false]);
    });

    it('reserves room for the longest name once, so it is not cut and every panel keeps the same width', () => {
      const { grid, yAxis } = horizontal();
      // An uppercase character is about 7.5 px wide at the axis font size.
      const longest = 'TECNOLOGIA Y ELECTRONICA'.length;
      expect(yAxis[0].axisLabel.width).toBeGreaterThanOrEqual(longest * 7.5);
      expect(new Set(grid.map((g: any) => g.width)).size).toBe(1);
      expect(grid[1].left - grid[0].left).toBeLessThan(
        grid[0].left + grid[0].width,
      );
      expect(yAxis[0].axisLabel.width).toBeLessThanOrEqual(grid[0].left);
      expect(yAxis[0].axisLabel.overflow).toBe('truncate');
    });

    it('still makes room for the names in every panel when the option is off', () => {
      const { grid, yAxis } = horizontal({ outer_axis_labels: false });
      grid.forEach((g: any, i: number) => {
        expect(g.left - i * (900 / 4)).toBeGreaterThan(56);
      });
      expect(yAxis.every((axis: any) => axis.axisLabel.show)).toBe(true);
      expect(yAxis[0].axisLabel.overflow).toBe('truncate');
    });
  });
});

describe('SmallMultiples transformProps base axis sort', () => {
  const buckets = [
    { bucket: '1K-5K', a: 1, b: 2 },
    { bucket: '10K-25K', a: 3, b: 4 },
    { bucket: '< 1K', a: 5, b: 6 },
  ];
  const ranks = [
    { bucket: '< 1K', _orden: 0 },
    { bucket: '1K-5K', _orden: 1000 },
    { bucket: '10K-25K', _orden: 10000 },
  ];
  const sorted = (
    formData: Record<string, unknown>,
    data: Record<string, unknown>[] = buckets,
    sortRows?: Record<string, unknown>[],
  ) => {
    const props = makeProps(
      { x_axis: 'bucket', series_type: 'bar', ...formData },
      data,
    );
    props.queriesData[0].coltypes = props.queriesData[0].colnames.map(
      (name: string) =>
        name === 'bucket' || name === 'tier'
          ? GenericDataType.String
          : GenericDataType.Numeric,
    );
    if (sortRows) props.queriesData[1] = { data: sortRows } as any;
    return options(props);
  };

  it('orders the axis by the sort measure in every panel', () => {
    const { xAxis, series } = sorted(
      { x_axis_sort: '_orden', x_axis_sort_asc: true },
      buckets,
      ranks,
    );
    xAxis.forEach((axis: any) =>
      expect(axis.data).toEqual(['< 1K', '1K-5K', '10K-25K']),
    );
    expect(series[0].data).toEqual([5, 1, 3]);
    expect(series[1].data).toEqual([6, 2, 4]);
  });

  it('orders descending when ascending is off', () => {
    const { xAxis, series } = sorted(
      { x_axis_sort: '_orden', x_axis_sort_asc: false },
      buckets,
      ranks,
    );
    expect(xAxis[0].data).toEqual(['10K-25K', '1K-5K', '< 1K']);
    expect(series[0].data).toEqual([3, 1, 5]);
  });

  it('orders by the axis values themselves, numbers inside text in numeric order', () => {
    const { xAxis } = sorted({ x_axis_sort: 'bucket', x_axis_sort_asc: true }, [
      { bucket: 'b10', a: 1 },
      { bucket: 'b2', a: 2 },
      { bucket: 'a', a: 3 },
    ]);
    expect(xAxis[0].data).toEqual(['a', 'b2', 'b10']);
  });

  it('puts axis values the sort query did not return at the end', () => {
    const { xAxis } = sorted(
      { x_axis_sort: '_orden', x_axis_sort_asc: false },
      buckets,
      [ranks[0], ranks[1]],
    );
    expect(xAxis[0].data).toEqual(['1K-5K', '< 1K', '10K-25K']);
  });

  it('applies the same order when panels split into series', () => {
    const rows = [
      { bucket: '10K-25K', country: 'CL', tier: 't1', sum__num: 3 },
      { bucket: '< 1K', country: 'CL', tier: 't1', sum__num: 5 },
      { bucket: '1K-5K', country: 'CL', tier: 't1', sum__num: 1 },
    ];
    const { xAxis, series } = sorted(
      { x_axis_sort: '_orden', x_axis_sort_asc: false, series_by: ['tier'] },
      rows,
      ranks,
    );
    expect(xAxis[0].data).toEqual(['10K-25K', '1K-5K', '< 1K']);
    expect(series[0].data).toEqual([3, 1, 5]);
  });

  it('gives every panel the same order when panels split into series', () => {
    const rows = [
      { bucket: '< 1K', country: 'CL', tier: 't1', sum__num: 1 },
      { bucket: '10K-25K', country: 'CL', tier: 't1', sum__num: 2 },
      { bucket: '1K-5K', country: 'PE', tier: 't1', sum__num: 3 },
      { bucket: '< 1K', country: 'PE', tier: 't2', sum__num: 4 },
    ];
    const { xAxis, series } = sorted(
      { x_axis_sort: '_orden', x_axis_sort_asc: false, series_by: ['tier'] },
      rows,
      ranks,
    );
    xAxis.forEach((axis: any) =>
      expect(axis.data).toEqual(['10K-25K', '1K-5K', '< 1K']),
    );
    const byPanel = (index: number, name: string) =>
      series.find((s: any) => s.xAxisIndex === index && s.name === name).data;
    expect(byPanel(0, 't1')).toEqual([2, null, 1]);
    expect(byPanel(1, 't1')).toEqual([null, 3, null]);
    expect(byPanel(1, 't2')).toEqual([null, null, 4]);
  });

  it('keeps the data order when no sort is chosen', () => {
    const { xAxis } = sorted({});
    expect(xAxis[0].data).toEqual(['1K-5K', '10K-25K', '< 1K']);
  });
});
