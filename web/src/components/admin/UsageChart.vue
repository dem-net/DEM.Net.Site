<script setup lang="ts">
import { computed } from 'vue'
import { BarElement, CategoryScale, Chart as ChartJS, Legend, LinearScale, Tooltip, type ChartData, type ChartOptions } from 'chart.js'
import { Bar } from 'vue-chartjs'
import { AUDIENCES, AUDIENCE_LABELS, formatCount, type UsageSeries } from '@/composables/accountData'
import { SERIES_COLORS } from '@/composables/generationStats'

ChartJS.register(BarElement, CategoryScale, LinearScale, Legend, Tooltip)

/** Served calls per day, stacked by audience (fixed order and colors: the first three of the site's series palette). */
const props = defineProps<{ series: UsageSeries; label: string }>()

function cssVar(name: string) {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim()
}

const data = computed<ChartData<'bar', number[], string>>(() => {
  const surface = cssVar('--c-surface')
  return {
    labels: props.series.days,
    datasets: AUDIENCES.map((a, i) => ({
      label: AUDIENCE_LABELS[a],
      data: props.series.requests[a],
      backgroundColor: SERIES_COLORS[i],
      // A 2 px surface gap between stacked segments
      borderColor: surface,
      borderWidth: { top: 2 },
      borderSkipped: 'bottom' as const,
      borderRadius: i === AUDIENCES.length - 1 ? { topLeft: 4, topRight: 4 } : 0,
      maxBarThickness: 28,
    })),
  }
})

const options = computed<ChartOptions<'bar'>>(() => {
  const ink = cssVar('--c-ink-3')
  const text = cssVar('--c-ink-2')
  const grid = cssVar('--c-line')
  return {
    responsive: true,
    maintainAspectRatio: false,
    animation: false,
    interaction: { mode: 'index', intersect: false },
    scales: {
      x: {
        stacked: true,
        grid: { display: false },
        ticks: { color: ink, maxTicksLimit: 10, callback: (_v, i) => props.series.days[i]?.slice(5) },
      },
      y: {
        stacked: true,
        beginAtZero: true,
        grid: { color: grid },
        border: { display: false },
        ticks: { color: ink, maxTicksLimit: 5, callback: (v) => formatCount(Number(v)) },
      },
    },
    plugins: {
      legend: { position: 'top', align: 'start', labels: { color: text, boxWidth: 12, boxHeight: 12, useBorderRadius: true, borderRadius: 2 } },
      tooltip: {
        callbacks: {
          label: (item) => ` ${item.dataset.label}: ${formatCount(item.parsed.y ?? 0)}`,
          footer: (items) => `Total: ${formatCount(items.reduce((sum, it) => sum + (it.parsed.y ?? 0), 0))}`,
        },
      },
    },
  }
})
</script>

<template>
  <div class="h-64">
    <Bar :data="data" :options="options" role="img" :aria-label="`${label} per day, by audience`" />
  </div>
</template>
