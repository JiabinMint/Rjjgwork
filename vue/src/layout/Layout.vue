<template>
  <div class="app-shell">
    <Header/>
    <!-- 主体 -->
    <div class="app-body">
      <!-- 侧边栏 -->
      <Aside/>
      <!-- 内容区域 -->
      <main class="app-main">
        <div class="page-head">
          <div>
            <h1 class="page-title">{{ page.title }}</h1>
            <p class="page-sub">{{ page.sub }}</p>
          </div>
          <div class="crumb">首页<span>/</span><strong>{{ page.title }}</strong></div>
        </div>
        <div class="page-body">
          <router-view v-slot="{ Component }">
            <transition name="fade-slide" mode="out-in">
              <component :is="Component" :key="$route.path"/>
            </transition>
          </router-view>
        </div>
      </main>
    </div>
  </div>
</template>

<script>

import Header from "../components/Header";
import Aside from "../components/Aside";

const PAGES = {
  dashboard: { title: '展示板', sub: '馆藏与借阅数据总览' },
  monitoring: { title: '运行监控', sub: 'Prometheus 请求量与耗时' },
  book: {
    title: '图书管理', sub: '馆藏图书的登记、检索与上下架',
    readerTitle: '图书查询', readerSub: '检索馆藏图书并办理借阅'
  },
  user: { title: '读者管理', sub: '读者档案与账号权限维护' },
  lendrecord: {
    title: '借阅管理', sub: '借阅流水与归还进度跟踪',
    readerTitle: '借阅信息', readerSub: '本人借阅历史与归还进度'
  },
  bookwithuser: { title: '借阅状态', sub: '在借图书的实时状态' },
  person: { title: '个人信息', sub: '维护你的账号资料' },
  password: { title: '修改密码', sub: '定期更换密码以保障账号安全' }
}

export default {
  name: "Layout",
  components: {
    Header,
    Aside
  },
  data() {
    return {
      role: 2
    }
  },
  created() {
    const user = JSON.parse(sessionStorage.getItem("user") || "{}")
    this.role = user.role
  },
  computed: {
    page() {
      const key = (this.$route.path || '').replace('/', '')
      const conf = PAGES[key] || { title: '图书馆管理系统', sub: '' }
      if (this.role == 2 && conf.readerTitle) {
        return { title: conf.readerTitle, sub: conf.readerSub }
      }
      return { title: conf.title, sub: conf.sub }
    }
  }
}
</script>
