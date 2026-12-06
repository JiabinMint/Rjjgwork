<template>
  <section class="monitoring">
    <header class="monitoring-header">
      <div>
        <p>最近 {{ rangeMinutes }} 分钟的接口流量与平均耗时。每 15 秒更新。</p>
      </div>
      <div class="monitoring-actions">
        <button type="button" :disabled="loading" @click="refresh">{{ loading ? '读取中…' : '立即刷新' }}</button>
        <a href="http://localhost:3000/d/library-operations" target="_blank" rel="noopener noreferrer">打开 Grafana</a>
      </div>
    </header>
    <p v-if="error" role="status" class="monitoring-error">{{ error }}</p>
    <div class="monitoring-grid">
      <section class="monitoring-panel">
        <h2>接口请求量</h2>
        <p>每秒处理的请求数</p>
        <analytics-chart label="最近 15 分钟的每秒请求量" :option="qpsOption"/>
      </section>
      <section class="monitoring-panel">
        <h2>接口平均耗时</h2>
        <p>毫秒，以 1 分钟为采样窗口</p>
        <analytics-chart label="最近 15 分钟的接口平均耗时" :option="durationOption"/>
      </section>
    </div>
  </section>
</template>

<script>
import AnalyticsChart from '../components/AnalyticsChart.vue'
import request from '../utils/request'

function lineOption(samples, color, suffix, timeWindow) {
  const data = samples.map(([time, value]) => {
    const number = Number(value)
    return [time * 1000, Number.isFinite(number) ? number : null]
  })
  const validSamples = data.filter(([, value]) => value !== null).length
  return {
    animation: false,
    tooltip: {
      trigger: 'axis',
      formatter: points => {
        const point = points[0]
        if (!point) return '无样本'
        const [time, value] = point.value
        const label = new Date(time).toLocaleTimeString('zh-CN', { hour12: false })
        return label + '<br>' + (value === null ? '无样本' : Number(value).toFixed(2) + suffix)
      }
    },
    grid: { left: 14, right: 20, top: 18, bottom: 4, containLabel: true },
    xAxis: {
      type: 'time',
      min: timeWindow.start,
      max: timeWindow.end,
      axisLabel: { color: '#6F7D77', hideOverlap: true }
    },
    yAxis: { type: 'value', min: 0, splitLine: { lineStyle: { color: '#ECE7DB' } } },
    series: [{
      type: 'line',
      showSymbol: validSamples === 1,
      symbolSize: 7,
      lineStyle: { color, width: 2 },
      itemStyle: { color },
      data
    }]
  }
}

export default {
  components: { AnalyticsChart },
  data() {
    return {
      qps: [], averageMs: [], rangeMinutes: 15, loading: false, error: '', timer: null
    }
  },
  computed: {
    timeWindow() {
      const end = this.qps.length ? this.qps[this.qps.length - 1][0] * 1000 : Date.now()
      return { start: end - this.rangeMinutes * 60 * 1000, end }
    },
    qpsOption() { return lineOption(this.qps, '#2E8A6F', ' 次/秒', this.timeWindow) },
    durationOption() { return lineOption(this.averageMs, '#9A7134', ' ms', this.timeWindow) }
  },
  mounted() {
    this.refresh()
    this.timer = setInterval(() => this.refresh(), 15000)
  },
  beforeUnmount() {
    clearInterval(this.timer)
  },
  methods: {
    async refresh() {
      if (this.loading) return
      this.loading = true
      try {
        const response = await request.get('/monitoring')
        if (response.code !== '0') {
          this.error = response.msg
          return
        }
        this.qps = response.data.qps
        this.averageMs = response.data.averageMs
        this.rangeMinutes = response.data.rangeMinutes
        this.error = ''
      } catch (error) {
        this.error = '无法读取指标。请确认监控服务在线后刷新。'
      } finally {
        this.loading = false
      }
    }
  }
}
</script>

<style scoped>
.monitoring-header,
.monitoring-actions {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 12px;
}
.monitoring-header {
  justify-content: space-between;
  border-bottom: 1px solid #E6E1D6;
  padding: 6px 0 18px;
  margin-bottom: 18px;
}
h2 {
  margin: 0;
  color: #0F2E28;
  font-family: "Noto Serif SC", "Songti SC", Georgia, serif;
}
h2 { font-size: 18px; }
p { margin: 8px 0 0; color: #53665E; }
.monitoring-actions a,
.monitoring-actions button {
  border: 1px solid #537A6B;
  background: #FBFAF6;
  color: #0F2E28;
  border-radius: 6px;
  padding: 8px 13px;
  font: inherit;
  text-decoration: none;
  cursor: pointer;
}
.monitoring-actions :focus-visible { outline: 2px solid #9A7134; outline-offset: 2px; }
.monitoring-actions button:disabled { cursor: wait; opacity: .7; }
.monitoring-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px;
}
.monitoring-panel {
  border: 1px solid #E6E1D6;
  border-top: 3px solid #2E8A6F;
  border-radius: 8px;
  background: #FFF;
  padding: 16px;
  min-width: 0;
}
.monitoring-panel + .monitoring-panel { border-top-color: #9A7134; }
.monitoring-error { margin: 0 0 14px; color: #833622; }
@media (max-width: 850px) {
  .monitoring-grid { grid-template-columns: 1fr; }
}
</style>
