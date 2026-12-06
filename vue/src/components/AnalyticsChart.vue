<template>
  <div ref="element" class="analytics-chart" role="img" :aria-label="label"></div>
</template>

<script>
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import * as echarts from 'echarts'

export default {
  props: {
    option: { type: Object, required: true },
    label: { type: String, required: true }
  },
  setup(props) {
    const element = ref(null)
    let chart
    let resize
    function redraw() {
      if (chart) chart.setOption(props.option, true)
    }

    onMounted(() => {
      chart = echarts.init(element.value)
      resize = new ResizeObserver(() => chart.resize())
      resize.observe(element.value)
      redraw()
    })
    watch(() => props.option, redraw)
    onBeforeUnmount(() => {
      if (resize) resize.disconnect()
      if (chart) chart.dispose()
    })
    return { element }
  }
}
</script>

<style scoped>
.analytics-chart {
  width: 100%;
  height: 264px;
}
</style>
