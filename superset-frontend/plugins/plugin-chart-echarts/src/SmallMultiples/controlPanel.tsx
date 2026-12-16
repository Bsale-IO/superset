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
import { ensureIsArray, t } from '@superset-ui/core';
import {
  ControlPanelConfig,
  ControlPanelsContainerProps,
  ControlSubSectionHeader,
  D3_TIME_FORMAT_DOCS,
  getStandardizedControls,
  sections,
  sharedControls,
} from '@superset-ui/chart-controls';
import { DEFAULT_FORM_DATA } from './types';
import { OrientationType } from '../Timeseries/types';

const config: ControlPanelConfig = {
  controlPanelSections: [
    {
      label: t('Query'),
      expanded: true,
      controlSetRows: [
        ['x_axis'],
        ['time_grain_sqla'],
        ['metric'],
        [
          {
            name: 'groupby',
            config: {
              ...sharedControls.groupby,
              label: t('Panels by'),
              description: t(
                'One small chart is drawn for each value of this dimension.',
              ),
              multi: false,
              validators: [],
            },
          },
        ],
        [
          {
            name: 'series_by',
            config: {
              ...sharedControls.groupby,
              label: t('Series by'),
              description: t(
                'Optional. Splits each panel into one series per value of this dimension, with one shared legend.',
              ),
              multi: false,
              validators: [],
            },
          },
        ],
        ['adhoc_filters'],
        [
          {
            name: 'limit',
            config: {
              ...sharedControls.limit,
              label: t('Panel limit'),
              description: t(
                'Maximum number of panels, keeping the values with the highest metric.',
              ),
            },
          },
        ],
        ['timeseries_limit_metric'],
        ['order_desc'],
        ['row_limit'],
      ],
    },
    sections.titleControls,
    {
      label: t('Chart Options'),
      expanded: true,
      controlSetRows: [
        [
          {
            name: 'series_type',
            config: {
              type: 'SelectControl',
              label: t('Chart type'),
              renderTrigger: true,
              default: DEFAULT_FORM_DATA.seriesType,
              choices: [
                ['line', t('Line')],
                ['bar', t('Bar')],
              ],
              description: t('How each panel draws its series.'),
            },
          },
        ],
        [
          {
            name: 'orientation',
            config: {
              type: 'RadioButtonControl',
              label: t('Bar orientation'),
              renderTrigger: true,
              default: DEFAULT_FORM_DATA.orientation,
              options: [
                [OrientationType.Vertical, t('Vertical')],
                [OrientationType.Horizontal, t('Horizontal')],
              ],
              description: t('Orientation of the bars in each panel.'),
              visibility: ({ controls }: ControlPanelsContainerProps) =>
                controls?.series_type?.value === 'bar',
            },
          },
        ],
        [
          {
            name: 'stack',
            config: {
              type: 'CheckboxControl',
              label: t('Stack series'),
              renderTrigger: true,
              default: DEFAULT_FORM_DATA.stack,
              description: t(
                'Stack the bars of the "Series by" values inside each panel, so each bar shows the panel total.',
              ),
              visibility: ({ controls }: ControlPanelsContainerProps) =>
                controls?.series_type?.value === 'bar' &&
                ensureIsArray(controls?.series_by?.value).length > 0,
            },
          },
        ],
        [
          {
            name: 'n_columns',
            config: {
              type: 'SliderControl',
              label: t('Panels per row'),
              renderTrigger: true,
              min: 1,
              max: 8,
              step: 1,
              default: DEFAULT_FORM_DATA.nColumns,
            },
          },
        ],
        [
          {
            name: 'shared_y_axis',
            config: {
              type: 'CheckboxControl',
              label: t('Shared Y axis'),
              renderTrigger: true,
              default: DEFAULT_FORM_DATA.sharedYAxis,
              description: t(
                'Use the same Y range in every panel so they can be compared. Turn it off to let each panel fit its own values.',
              ),
            },
          },
        ],
        [
          {
            name: 'log_axis',
            config: {
              type: 'CheckboxControl',
              label: t('Logarithmic value axis'),
              renderTrigger: true,
              default: DEFAULT_FORM_DATA.logAxis,
              description: t(
                'Use a logarithmic scale for the values. Zero and negative values cannot be shown on it and are left as gaps.',
              ),
            },
          },
        ],
        [
          {
            name: 'outer_axis_labels',
            config: {
              type: 'CheckboxControl',
              label: t('Axis labels on outer panels only'),
              renderTrigger: true,
              default: DEFAULT_FORM_DATA.outerAxisLabels,
              description: t(
                'Label an axis once, on the first column or the bottom row, when it reads the same in every panel. The value axis keeps its labels on every panel when each panel has its own scale.',
              ),
            },
          },
        ],
        ['color_scheme'],
        // eslint-disable-next-line react/jsx-key
        [<ControlSubSectionHeader>{t('X Axis')}</ControlSubSectionHeader>],
        [
          {
            name: 'x_axis_time_format',
            config: {
              ...sharedControls.x_axis_time_format,
              default: DEFAULT_FORM_DATA.xAxisTimeFormat,
              description: D3_TIME_FORMAT_DOCS,
            },
          },
        ],
        // eslint-disable-next-line react/jsx-key
        [<ControlSubSectionHeader>{t('Y Axis')}</ControlSubSectionHeader>],
        ['y_axis_format'],
      ],
    },
  ],
  controlOverrides: {
    row_limit: {
      default: 10000,
    },
  },
  formDataOverrides: formData => ({
    ...formData,
    metric: getStandardizedControls().shiftMetric(),
    groupby: getStandardizedControls().popAllColumns().slice(0, 1),
  }),
};

export default config;
