<template>
  <div class="dashboard">
    <!-- 指标卡 -->
    <div class="stat-grid">
      <div class="stat-card" v-for="item in cards" :key="item.title">
        <svg class="stat-icon" aria-hidden="true">
          <use :xlink:href="item.icon"></use>
        </svg>
        <span class="stat-label">{{ item.title }}</span>
        <span class="stat-value">{{ item.data }}</span>
        <span class="stat-rule"></span>
      </div>
    </div>

    <!-- 统计图表 -->
    <div class="chart-card">
      <div class="chart-head">
        <div>
          <h3 class="chart-title">馆藏与流通概览</h3>
          <p class="chart-time">{{ timer }}</p>
        </div>
        <span class="chart-badge">实时数据</span>
      </div>
      <div ref="chartEl" class="chart"></div>
    </div>
    <div v-if="lendTrend.length" class="distribution-grid">
      <section class="chart-card">
        <h3 class="chart-title">近 30 天借阅趋势</h3>
        <analytics-chart label="近 30 天的每日借阅次数折线图" :option="trendOption"/>
      </section>
      <section class="chart-card">
        <h3 class="chart-title">馆藏库存</h3>
        <analytics-chart label="馆藏图书在架和借出占比图" :option="inventoryOption"/>
      </section>
    </div>
  </div>
</template>

<script>
import * as echarts from 'echarts'
import {ElMessage} from "element-plus";
import request from "../utils/request";
import AnalyticsChart from "../components/AnalyticsChart.vue";

export default {
  components: { AnalyticsChart },
  data() {
    return {
      cards: [
        { title: '已借阅', data: 0, icon: '#iconlend-record-pro' },
        { title: '总访问', data: 0, icon: '#iconvisit' },
        { title: '图书数', data: 0, icon: '#iconbook-pro' },
        { title: '用户数', data: 0, icon: '#iconpopulation' }
      ],
      timer: '',
      lendTrend: [],
      inventory: {}
    }
  },
  computed: {
    trendOption() {
      return {
        color: ['#2E8A6F'],
        tooltip: { trigger: 'axis' },
        grid: { left: 12, right: 16, top: 20, bottom: 6, containLabel: true },
        xAxis: { type: 'category', boundaryGap: false, data: this.lendTrend.map(point => point.date.slice(5)) },
        yAxis: { type: 'value', minInterval: 1 },
        series: [{ name: '借阅次数', type: 'line', showSymbol: false, data: this.lendTrend.map(point => point.count) }]
      }
    },
    inventoryOption() {
      const inventory = this.inventory
      const slices = [
        { name: '在架', value: inventory.available || 0 },
        { name: '借出', value: inventory.borrowed || 0 },
        { name: '未标记', value: inventory.unclassified || 0 }
      ]
      return {
        tooltip: { trigger: 'item', formatter: '{b} {c} 本（{d}%）' },
        legend: { bottom: 3 },
        color: ['#2E8A6F', '#B08746', '#C2C5BC'],
        series: [{
          name: '馆藏库存',
          type: 'pie',
          radius: ['43%', '65%'],
          center: ['50%', '44%'],
          label: { show: false },
          stillShowZeroSum: false,
          data: slices.filter(slice => slice.value > 0)
        }]
      }
    }
  },
  created() {
    // 非响应式持有，避免把 ECharts 实例塞进 data 造成深度代理
    this.chart = null
    this.timerId = null
    this.onResize = null
  },
  mounted() {
    this.circleTimer()
    this.loadStats()
  },
  // 离开页面必须销毁实例：否则下次进入时 DOM 上会残留旧实例标记，
  // echarts.init 拿到的是已经脱离文档的实例，画布一片空白。
  beforeUnmount() {
    if (this.timerId) clearInterval(this.timerId)
    if (this.onResize) window.removeEventListener('resize', this.onResize)
    if (this.chart) {
      this.chart.dispose()
      this.chart = null
    }
  },
  methods: {
    loadStats() {
      request.get("/dashboard").then(res => {
        if (res.code == 0) {
          this.cards[0].data = res.data.lendRecordCount
          this.cards[1].data = res.data.visitCount
          this.cards[2].data = res.data.bookCount
          this.cards[3].data = res.data.userCount
          this.lendTrend = res.data.lendTrend || []
          this.inventory = res.data.inventory || {}
        } else {
          ElMessage.error(res.msg)
        }
        // 等数据渲染完、容器有了实际尺寸再画图
        this.$nextTick(() => this.renderChart())
      }).catch(() => {
        this.$nextTick(() => this.renderChart())
      })
    },
    renderChart() {
      const el = this.$refs.chartEl
      if (!el) return
      // 容器上若已有实例，先销毁，确保每次都是干净的画布
      const existed = echarts.getInstanceByDom(el)
      if (existed) existed.dispose()
      if (this.chart) {
        this.chart.dispose()
        this.chart = null
      }

      const chart = echarts.init(el)
      this.chart = chart
      chart.setOption({
        tooltip: {
          trigger: 'axis',
          axisPointer: {type: 'shadow'},
          backgroundColor: 'rgba(15, 46, 40, .94)',
          borderWidth: 0,
          padding: [10, 14],
          textStyle: {color: '#F6F3EC', fontSize: 12}
        },
        grid: {
          left: 6,
          right: 18,
          top: 34,
          bottom: 4,
          containLabel: true
        },
        xAxis: {
          type: 'category',
          data: this.cards.map(item => item.title),
          axisTick: {show: false},
          axisLine: {lineStyle: {color: '#E6E1D6'}},
          axisLabel: {color: '#6F7D77', fontSize: 12, margin: 14}
        },
        yAxis: {
          type: 'value',
          splitLine: {lineStyle: {color: '#F3F0E9'}},
          axisLabel: {color: '#A7B0AC', fontSize: 11}
        },
        series: [
          {
            type: 'bar',
            barWidth: 46,
            label: {
              show: true,
              position: 'top',
              color: '#1C2B27',
              fontWeight: 600,
              fontSize: 13
            },
            itemStyle: {
              borderRadius: [8, 8, 0, 0],
              color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
                {offset: 0, color: '#2E8A6F'},
                {offset: 1, color: '#17604D'}
              ])
            },
            data: this.cards.map(item => item.data)
          }
        ]
      })

      if (this.onResize) window.removeEventListener('resize', this.onResize)
      this.onResize = () => chart.resize()
      window.addEventListener('resize', this.onResize)
    },
    circleTimer() {
      this.getTimer()
      this.timerId = setInterval(() => {
        this.getTimer()
      }, 1000)
    },
    getTimer() {
      this.timer = new Date().toLocaleString('zh-CN')
    }
  }
}
</script>

<style scoped>
.dashboard {
  display: flex;
  flex-direction: column;
  gap: 18px;
}

/* 顶部指标卡 */
.stat-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 16px;
}

.stat-card {
  position: relative;
  overflow: hidden;
  padding: 20px 22px 22px;
  border-radius: 16px;
  background: linear-gradient(160deg, #FFFFFF 0%, #FAF8F3 100%);
  border: 1px solid var(--line, #E6E1D6);
  transition: transform .22s ease, box-shadow .22s ease;
}

.stat-card:hover {
  transform: translateY(-3px);
  box-shadow: 0 16px 32px -20px rgba(16, 42, 36, .5);
}

.stat-card .stat-icon {
  position: absolute;
  right: 16px;
  top: 16px;
  width: 38px;
  height: 38px;
  /* 压成单色水印 */
  filter: grayscale(1) brightness(0.55);
  opacity: .13;
}

.stat-label {
  display: block;
  font-size: 12.5px;
  letter-spacing: .12em;
  color: #6F7D77;
  font-weight: 500;
}

.stat-value {
  display: block;
  margin-top: 14px;
  font-family: "Noto Serif SC", "Songti SC", Georgia, serif;
  font-size: 34px;
  line-height: 1;
  font-weight: 600;
  color: #0F2E28;
  font-variant-numeric: tabular-nums;
}

.stat-rule {
  display: block;
  width: 26px;
  height: 3px;
  margin-top: 16px;
  border-radius: 3px;
  background: linear-gradient(90deg, #C2A268, rgba(194, 162, 104, .2));
}

/* 图表卡 */
.chart-card {
  padding: 22px 24px 14px;
  border-radius: 16px;
  background: #FFFFFF;
  border: 1px solid var(--line, #E6E1D6);
}

.chart-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  padding-bottom: 14px;
  border-bottom: 1px solid #F3F0E9;
}

.chart-title {
  font-family: "Noto Serif SC", "Songti SC", Georgia, serif;
  font-size: 16px;
  font-weight: 600;
  letter-spacing: .06em;
  color: #0F2E28;
}

.chart-time {
  margin-top: 6px;
  font-size: 12px;
  letter-spacing: .06em;
  color: #6F7D77;
  font-variant-numeric: tabular-nums;
}

.chart-badge {
  padding: 5px 12px;
  border-radius: 999px;
  font-size: 11px;
  letter-spacing: .1em;
  color: #12503F;
  background: #E7F0EC;
  border: 1px solid rgba(27, 107, 87, .16);
}

.chart {
  width: 100%;
  height: 340px;
  margin-top: 12px;
}

@media (max-width: 1280px) {
  .stat-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
.distribution-grid {
  display: grid;
  grid-template-columns: minmax(0, 3fr) minmax(0, 2fr);
  gap: 16px;
}
.distribution-grid section {
  min-width: 0;
}
@media (max-width: 850px) {
  .distribution-grid { grid-template-columns: 1fr; }
}
</style>
