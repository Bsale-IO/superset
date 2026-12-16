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
import { QueryFormColumn, QueryFormData } from '@superset-ui/core';
import { BaseChartProps, BaseTransformedProps } from '../types';
import { OrientationType } from '../Timeseries/types';

export type SmallMultiplesSeriesType = 'line' | 'bar';

export type EchartsSmallMultiplesFormData = QueryFormData & {
  colorScheme?: string;
  seriesType: SmallMultiplesSeriesType;
  orientation: OrientationType;
  nColumns: number;
  sharedYAxis: boolean;
  logAxis: boolean;
  stack: boolean;
  outerAxisLabels: boolean;
  seriesBy?: QueryFormColumn | QueryFormColumn[];
  yAxisFormat?: string;
  xAxisTimeFormat?: string;
};

export const DEFAULT_FORM_DATA: Partial<EchartsSmallMultiplesFormData> = {
  seriesType: 'line',
  orientation: OrientationType.Vertical,
  nColumns: 3,
  sharedYAxis: true,
  logAxis: false,
  stack: false,
  outerAxisLabels: true,
  yAxisFormat: 'SMART_NUMBER',
  xAxisTimeFormat: 'smart_date',
};

export interface EchartsSmallMultiplesChartProps
  extends BaseChartProps<EchartsSmallMultiplesFormData> {
  formData: EchartsSmallMultiplesFormData;
}

export type SmallMultiplesTransformedProps =
  BaseTransformedProps<EchartsSmallMultiplesFormData>;
