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
  ensureIsArray,
  getMetricLabel,
  QueryFormData,
  QueryFormMetric,
  QueryObject,
} from '@superset-ui/core';
import buildTimeseriesQuery from '../Timeseries/buildQuery';

/**
 * Same query as the timeseries charts, restricted to what this chart draws:
 * one metric pivoted by one dimension, so each column after the pivot is one
 * panel and dropping the metric name leaves the bare category as its title.
 * The "Panels by" control is single-select and stores a scalar, while the
 * backend expects `series_columns` as a list. Analytics options this control
 * panel does not expose are cleared: a saved or API-supplied form data could
 * still carry them, and each would add columns drawn as spurious panels.
 *
 * With "Series by" and "Panels by" both set, each panel splits into several series. The pivot
 * would join both values into one column name that cannot be split back
 * safely (a value may contain a comma), so the query returns plain rows of
 * time, panel, series and value instead, and the chart groups them. The
 * series limit still ranks the panel dimension only, so "Panel limit" keeps
 * limiting panels rather than panel and series combinations.
 *
 * Sorting the base axis by a measure ("X-Axis Sort By") adds a second query:
 * that measure per axis value over all panels. One order for the whole chart
 * keeps every panel aligned, and the measure is computed over all the data,
 * so `min(...)` of a bucket is the bucket's own minimum, not one panel's.
 */
export default function buildQuery(formData: QueryFormData) {
  const seriesBy = ensureIsArray(formData.series_by).slice(0, 1);
  const hasSeries =
    seriesBy.length > 0 && ensureIsArray(formData.groupby).length > 0;
  const context = buildTimeseriesQuery({
    ...formData,
    metrics: ensureIsArray(formData.metric),
    groupby: ensureIsArray(formData.groupby).slice(0, 1),
    truncate_metric: true,
    time_compare: [],
    comparison_type: undefined,
    rolling_type: undefined,
    contributionMode: undefined,
    forecastEnabled: false,
    x_axis_sort: undefined,
  });
  const queries = hasSeries
    ? context.queries.map<QueryObject>(query => ({
        ...query,
        columns: [...(query.columns ?? []), ...seriesBy],
        post_processing: [],
      }))
    : context.queries;
  const sortMetric = [formData.metric, formData.timeseries_limit_metric]
    .filter((metric): metric is QueryFormMetric => Boolean(metric))
    .find(metric => getMetricLabel(metric) === formData.x_axis_sort);
  if (!sortMetric) return { ...context, queries };
  const [main] = queries;
  const sortQuery: QueryObject = {
    ...main,
    columns: (main.columns ?? []).slice(0, 1),
    metrics: [sortMetric],
    orderby: [[sortMetric, formData.x_axis_sort_asc !== false]],
    series_columns: [],
    series_limit: 0,
    series_limit_metric: undefined,
    post_processing: [],
  };
  return { ...context, queries: [...queries, sortQuery] };
}
