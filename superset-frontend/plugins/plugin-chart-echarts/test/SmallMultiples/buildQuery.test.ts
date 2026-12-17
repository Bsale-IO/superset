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
import { SqlaFormData } from '@superset-ui/core';
import buildQuery from '../../src/SmallMultiples/buildQuery';

describe('SmallMultiples buildQuery', () => {
  const formData: SqlaFormData = {
    datasource: '5__table',
    viz_type: 'echarts_small_multiples',
    x_axis: 'ds',
    time_grain_sqla: 'P1M',
    metric: 'sum__num',
    groupby: ['country'],
  };

  it('queries the single metric split by the panel dimension', () => {
    const [query] = buildQuery(formData).queries;
    expect(query.metrics).toEqual(['sum__num']);
    expect(query.columns).toEqual([
      expect.objectContaining({ sqlExpression: 'ds' }),
      'country',
    ]);
    expect(query.series_columns).toEqual(['country']);
  });

  it('sends the panel dimension as a list when the control stores a single value', () => {
    const [query] = buildQuery({
      ...formData,
      groupby: 'country' as any,
    }).queries;
    expect(query.series_columns).toEqual(['country']);
    expect(query.columns).toEqual([
      expect.objectContaining({ sqlExpression: 'ds' }),
      'country',
    ]);
  });

  it('ignores analytics options the chart does not expose, so no extra panels appear', () => {
    const [query] = buildQuery({
      ...formData,
      time_compare: ['1 year ago'],
      comparison_type: 'values',
      rolling_type: 'sum',
      rolling_periods: 3,
      contributionMode: 'row',
      forecastEnabled: true,
    }).queries;
    expect(query.time_offsets).toEqual([]);
    const operations = (query.post_processing ?? [])
      .filter(Boolean)
      .map(op => (op as { operation?: string })?.operation);
    expect(operations).not.toContain('rolling');
    expect(operations).not.toContain('contribution');
    expect(operations).not.toContain('prophet');
  });

  it('queries plain rows, without pivoting, when each panel also splits into series', () => {
    const [query] = buildQuery({ ...formData, series_by: 'type' }).queries;
    expect(query.metrics).toEqual(['sum__num']);
    expect(query.columns).toEqual([
      expect.objectContaining({ sqlExpression: 'ds' }),
      'country',
      'type',
    ]);
    expect(query.post_processing ?? []).toEqual([]);
  });

  it('keeps the pivoted query when Series by is set without Panels by', () => {
    const [query] = buildQuery({
      ...formData,
      groupby: [],
      series_by: 'type',
    }).queries;
    expect(query.columns).toEqual([
      expect.objectContaining({ sqlExpression: 'ds' }),
    ]);
    expect(query.post_processing?.length).toBeGreaterThan(0);
  });

  it('limits the number of panels, not the panel and series combinations', () => {
    const [query] = buildQuery({
      ...formData,
      series_by: 'type',
      limit: 4,
    }).queries;
    expect(query.series_columns).toEqual(['country']);
    expect(query.series_limit).toBe(4);
  });

  it('pivots one column per panel value and drops the metric name from it', () => {
    const [query] = buildQuery(formData).queries;
    const operations = query.post_processing?.filter(Boolean) ?? [];
    expect(operations).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          operation: 'pivot',
          options: expect.objectContaining({ columns: ['country'] }),
        }),
        expect.objectContaining({
          operation: 'rename',
          options: expect.objectContaining({ columns: { sum__num: null } }),
        }),
        expect.objectContaining({ operation: 'flatten' }),
      ]),
    );
  });

  describe('base axis sort', () => {
    const orden = {
      expressionType: 'SQL',
      sqlExpression: 'min(avg_monthly_sales)',
      label: '_orden',
    };
    const categorical: SqlaFormData = {
      ...formData,
      x_axis: 'bucket',
      time_grain_sqla: undefined,
      timeseries_limit_metric: orden as any,
    };

    it('asks for the sort measure per axis value over all panels, in a second query', () => {
      const { queries } = buildQuery({
        ...categorical,
        x_axis_sort: '_orden',
        x_axis_sort_asc: false,
      });
      expect(queries).toHaveLength(2);
      const [main, sort] = queries;
      expect(main.series_columns).toEqual(['country']);
      expect(sort.columns).toEqual([main.columns?.[0]]);
      expect(sort.metrics).toEqual([orden]);
      expect(sort.orderby).toEqual([[orden, false]]);
      expect(sort.series_columns).toEqual([]);
      expect(sort.series_limit).toBe(0);
      expect(sort.series_limit_metric).toBeUndefined();
      expect(sort.post_processing).toEqual([]);
    });

    it('measures the sort under the same filters as the chart', () => {
      const filter = { col: 'country', op: 'IN', val: ['CL'] };
      const [main, sort] = buildQuery({
        ...categorical,
        x_axis_sort: '_orden',
        adhoc_filters: [
          {
            expressionType: 'SIMPLE',
            subject: 'country',
            operator: 'IN',
            comparator: ['CL'],
            clause: 'WHERE',
          },
        ],
      } as any).queries;
      expect(main.filters).toEqual([filter]);
      expect(sort.filters).toEqual(main.filters);
      expect(sort.extras).toEqual(main.extras);
    });

    it('can sort by the chart metric too', () => {
      const [, sort] = buildQuery({
        ...categorical,
        x_axis_sort: 'sum__num',
        x_axis_sort_asc: true,
      }).queries;
      expect(sort.metrics).toEqual(['sum__num']);
    });

    it('needs no second query to sort by the axis values themselves', () => {
      expect(
        buildQuery({ ...categorical, x_axis_sort: 'bucket' }).queries,
      ).toHaveLength(1);
      expect(buildQuery(categorical).queries).toHaveLength(1);
    });
  });
});
