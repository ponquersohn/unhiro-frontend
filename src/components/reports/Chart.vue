<script setup lang="ts">
import { onMounted, onBeforeUnmount, ref, watch } from 'vue'
import * as ec from 'echarts/core'
import { HeatmapChart, ScatterChart, LineChart, PieChart, BarChart } from 'echarts/charts'
import {
  GridComponent,
  TooltipComponent,
  VisualMapComponent,
  CalendarComponent,
  LegendComponent,
} from 'echarts/components'
import { SVGRenderer } from 'echarts/renderers'
import {
  values,
  count,
  color,
  labels,
  levels,
  access,
  type Report,
  type Selection,
} from './model'
ec.use([
  HeatmapChart,
  ScatterChart,
  LineChart,
  PieChart,
  BarChart,
  GridComponent,
  TooltipComponent,
  VisualMapComponent,
  CalendarComponent,
  LegendComponent,
  SVGRenderer,
])
const props = defineProps<{ mode: string; data: Report; mini?: boolean }>()
const emit = defineEmits<{ pick: [Selection] }>()
const el = ref<HTMLElement>()
let chart: ec.ECharts
function option() {
  const {
    mode,
    mini,
    data: { groups: g, metrics, generated },
  } = props
  const base = {
    animationDuration: 350,
    color: ['#49dcca', '#9982ff', '#ff9976'],
    textStyle: { color: '#95a5bc' },
    tooltip: { show: !mini, renderMode: 'richText', formatter: (e: any) => e.data.tip || e.name },
    grid: { left: mini ? 5 : 90, right: mini ? 5 : 42, top: mini ? 8 : 52, bottom: mini ? 8 : 55 },
  }
  const axis = (data: string[], name: string) => ({
    type: 'category',
    data,
    show: !mini,
    name,
    nameLocation: 'middle',
    nameGap: 32,
    axisLabel: { color: '#879ab6' },
  })
  if (mode === 'executive-overview') {
    const total = metrics.Identities
    return {
      ...base,
      series: Object.entries(metrics)
        .slice(1)
        .map(([name, n], i) => {
          const pick = [{ risk: 'elevated' }, { radius: 'elevated' }, { expiring: 'yes' }][i]
          return {
            type: 'pie',
            center: [17 + i * 33 + '%', '50%'],
            radius: mini ? ['23%', '29%'] : ['42%', '53%'],
            label: { show: false },
            data: [
              {
                value: n,
                pick,
                tip: name + ' · ' + n + ' / ' + total,
                itemStyle: { color: base.color[i] },
                label: {
                  show: true,
                  position: 'center',
                  color: base.color[i],
                  fontWeight: 600,
                  fontSize: mini ? 10 : 14,
                  formatter:
                    ((100 * n) / total).toFixed(1) +
                    '%' +
                    (mini ? '' : '\n' + name + '\n' + n + ' / ' + total),
                },
              },
              { value: total - n, itemStyle: { color: '#34425b' }, tip: 'Remaining · ' + (total - n) },
            ],
          }
        }),
    }
  }
  if (mode === 'credential-health' || mode === 'calendar') {
    const days = Array.from({ length: 91 }, (_, i) =>
      new Date(Date.parse(generated) + i * 86400000).toISOString().slice(0, 10),
    )
    if (mode === 'calendar') {
      const data = days.map((day) => ({
        value: [day, count(g, { day })],
        pick: { day },
        tip: day + ' · ' + count(g, { day }),
      }))
      return {
        ...base,
        calendar: {
          range: [days[0], days[90]],
          top: 35,
          bottom: 8,
          left: 50,
          right: 15,
          yearLabel: { show: false },
          splitLine: { show: false },
          itemStyle: { borderWidth: 2, borderColor: '#192338' },
        },
        visualMap: {
          show: false,
          min: 0,
          max: Math.max(1, ...data.map((d) => Number(d.value[1]))),
          inRange: { color: ['#26324b', '#7867ea', '#42e7cd'] },
        },
        series: [{ type: 'heatmap', coordinateSystem: 'calendar', data }],
      }
    }
    return {
      ...base,
      legend: { show: !mini, textStyle: { color: '#879ab6' }, selectedMode: false },
      xAxis: { ...axis(days, 'UTC expiration date'), axisLabel: { formatter: (d: string) => d.slice(5) } },
      yAxis: { type: 'value', show: !mini, minInterval: 1 },
      series: ['certificate', 'client secret'].map((kind) => ({
        type: 'line',
        name: kind,
        smooth: 0.35,
        stack: 'due',
        areaStyle: { opacity: 0.64 },
        showSymbol: !mini,
        symbolSize: 6,
        data: days.map((day) => ({
          value: count(g, { kind, day }),
          pick: { kind, day },
          tip: day + ' · ' + kind + ' · ' + count(g, { kind, day }),
        })),
      })),
    }
  }
  if (access[mode]) {
    const reaches = access[mode].reach
    // Strongest access at the top, widest grant on the left.
    const rows = access[mode].levels.map((l) => l[0]).reverse()
    const data = reaches.flatMap((reach, i) =>
      rows.flatMap((level, j) => {
        const pick = { reach, level },
          n = count(g, pick)
        return n
          ? [{ value: [i, j, n], pick, tip: level + ' · ' + reach + ' · ' + n, itemStyle: { color: color(level) } }]
          : []
      }),
    )
    const max = Math.max(1, ...data.map((d) => d.value[2]))
    return {
      ...base,
      grid: { ...base.grid, left: mini ? 5 : 110 },
      xAxis: axis(reaches, labels.reach),
      yAxis: { ...axis(rows, labels.level), nameGap: 90 },
      series: [
        {
          type: 'scatter',
          symbolSize: (v: number[]) => Math.max(4, Math.sqrt(v[2] / max) * (mini ? 24 : 50)),
          label: { show: !mini, color: '#899aba', formatter: (e: any) => e.value[2] + '', position: 'top' },
          data,
        },
      ],
    }
  }
  if (mode in labels) {
    const keys = values(g, mode)
    return {
      ...base,
      grid: { ...base.grid, top: 15, bottom: 28 },
      xAxis: axis(keys, ''),
      yAxis: { type: 'value', show: false },
      series: [
        {
          type: 'bar',
          barMaxWidth: 65,
          label: { show: true, position: 'top', color: '#879ab6' },
          data: keys.map((k) => ({
            value: count(g, { [mode]: k }),
            pick: { [mode]: k },
            itemStyle: { color: color(k) },
            tip: k + ' · ' + count(g, { [mode]: k }),
          })),
        },
      ],
    }
  }
  const heat = mode === 'risk-anatomy',
    x = heat ? 'direct' : 'risk',
    y = heat ? 'inherited' : 'radius'
  const data = levels.flatMap((a, i) =>
    levels.flatMap((b, j) => {
      const pick = { [x]: a, [y]: b },
        n = count(g, pick)
      return n
        ? [
            {
              value: [i, j, n],
              pick,
              tip: a + ' × ' + b + ' · ' + n,
              itemStyle: heat
                ? { borderColor: '#192338', borderWidth: 2, ...(!i || !j ? { color: color('unknown') } : {}) }
                : { color: !i || !j ? color('unknown') : i >= 4 && j >= 4 ? color('critical') : color(b) },
            },
          ]
        : []
    }),
  )
  const max = Math.max(...data.map((d) => d.value[2]))
  return {
    ...base,
    xAxis: axis(levels, labels[x]),
    yAxis: { ...axis(levels, labels[y]), nameGap: 70 },
    visualMap: heat
      ? { show: false, min: 0, max, inRange: { color: ['#44519b', '#9974ed', '#ff668e'] } }
      : undefined,
    series: [
      {
        type: heat ? 'heatmap' : 'scatter',
        symbolSize: (v: number[]) => Math.sqrt(v[2] / max) * (mini ? 20 : 52),
        label: {
          show: !mini,
          color: heat ? 'white' : '#899aba',
          textBorderWidth: 0,
          formatter: (e: any) => e.value[2] + '',
          position: heat ? 'inside' : 'top',
        },
        data,
      },
    ],
  }
}
function draw() {
  chart?.setOption(option() as ec.EChartsCoreOption, true)
}
const observer = new ResizeObserver(() => chart?.resize())
onMounted(() => {
  chart = ec.init(el.value, null, { renderer: 'svg' })
  observer.observe(el.value!)
  chart.on('click', (e: any) => {
    if (e.data?.pick) emit('pick', e.data.pick)
  })
  draw()
})
watch(() => [props.mode, props.data], draw)
onBeforeUnmount(() => {
  observer.disconnect()
  chart?.dispose()
})
</script>
<template><div ref="el" class="h-full w-full" /></template>
