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
import { ensureIsArray, QueryFormData, QueryObject } from '@superset-ui/core';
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
  if (!hasSeries) return context;
  return {
    ...context,
    queries: context.queries.map<QueryObject>(query => ({
      ...query,
      columns: [...(query.columns ?? []), ...seriesBy],
      post_processing: [],
    })),
  };
}
