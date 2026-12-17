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
import { GenericDataType } from '@superset-ui/core';
import controlPanel from '../../src/SmallMultiples/controlPanel';

const sortControl = controlPanel.controlPanelSections
  .flatMap(section => section?.controlSetRows ?? [])
  .flat()
  .find((item: any) => item?.name === 'x_axis_sort') as any;

const state = (xAxis: string, xType: GenericDataType) =>
  ({
    datasource: { verbose_map: {} },
    controls: {
      x_axis: { value: xAxis },
      metric: { value: 'sum__num' },
      timeseries_limit_metric: {
        value: {
          expressionType: 'SQL',
          sqlExpression: 'min(x)',
          label: '_orden',
        },
      },
      datasource: {
        datasource: {
          columns: [
            {
              column_name: xAxis,
              type_generic: xType,
              is_dttm: xType === GenericDataType.Temporal,
            },
          ],
        },
      },
    },
  }) as any;

describe('SmallMultiples x axis sort control', () => {
  const mapState = sortControl.config.mapStateToProps;

  it('offers the axis column, the metric and the "Sort query by" measure', () => {
    const { options } = mapState(state('bucket', GenericDataType.String), {
      value: undefined,
    });
    expect(options.map((o: any) => o.value)).toEqual([
      'bucket',
      'sum__num',
      '_orden',
    ]);
  });

  it('keeps a sort that is still one of the options', () => {
    expect(
      mapState(state('bucket', GenericDataType.String), { value: '_orden' })
        .shouldReset,
    ).toBe(false);
  });

  it('clears a sort that is no longer one of the options', () => {
    expect(
      mapState(state('bucket', GenericDataType.String), { value: 'gone' })
        .shouldReset,
    ).toBe(true);
  });

  it('clears the sort when the axis becomes temporal', () => {
    expect(
      mapState(state('ds', GenericDataType.Temporal), { value: 'sum__num' })
        .shouldReset,
    ).toBe(true);
  });
});
