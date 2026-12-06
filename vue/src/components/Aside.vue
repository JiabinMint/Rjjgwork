<template>
  <aside class="app-aside">
    <el-menu
        :default-active="path"
        class="app-menu"
        router
    >
      <div class="menu-section">总览</div>
      <el-menu-item index="/dashboard">
        <svg class="icon" aria-hidden="true">
          <use xlink:href="#icondashboard"></use>
        </svg>
        <span>展示板</span>
      </el-menu-item>

      <el-menu-item index="/monitoring" v-if="user.role == 1">
        <svg class="icon" aria-hidden="true">
          <use xlink:href="#iconvisit"></use>
        </svg>
        <span>运行监控</span>
      </el-menu-item>

      <div class="menu-section">馆藏与流通</div>
      <el-menu-item index="/book" v-if="user.role == 1">
        <svg class="icon" aria-hidden="true">
          <use xlink:href="#iconbook"></use>
        </svg>
        <span>书籍管理</span>
      </el-menu-item>
      <el-menu-item index="/book" v-if="user.role == 2">
        <svg class="icon" aria-hidden="true">
          <use xlink:href="#iconbook"></use>
        </svg>
        <span>图书查询</span>
      </el-menu-item>
      <el-menu-item index="/user" v-if="user.role == 1">
        <svg class="icon" aria-hidden="true">
          <use xlink:href="#iconreader"></use>
        </svg>
        <span>读者管理</span>
      </el-menu-item>
      <el-menu-item index="/lendrecord" v-if="user.role == 1">
        <svg class="icon" aria-hidden="true">
          <use xlink:href="#iconlend-record"></use>
        </svg>
        <span>借阅管理</span>
      </el-menu-item>
      <el-menu-item index="/lendrecord" v-if="user.role == 2">
        <svg class="icon" aria-hidden="true">
          <use xlink:href="#iconlend-record"></use>
        </svg>
        <span>借阅信息</span>
      </el-menu-item>
      <el-menu-item index="/bookwithuser">
        <el-icon><grid/></el-icon>
        <span>借阅状态</span>
      </el-menu-item>

      <div class="menu-section">我的账户</div>
      <el-menu-item index="/person">
        <svg class="icon" aria-hidden="true">
          <use xlink:href="#icon-mingpian"></use>
        </svg>
        <span>个人信息</span>
      </el-menu-item>
      <el-menu-item index="/password">
        <svg class="icon" aria-hidden="true">
          <use xlink:href="#icon-mima"></use>
        </svg>
        <span>修改密码</span>
      </el-menu-item>
    </el-menu>

    <div class="app-aside-footer">
      <div>LIBRARY MANAGEMENT</div>
      <div>馆藏 · 流通 · 阅读</div>
    </div>
  </aside>
</template>

<script>

export default {
  name: "Aside",
  components: {},
  created() {
    let userStr = sessionStorage.getItem("user") || "{}"
    this.user = JSON.parse(userStr)
  },
  data() {
    return {
      user: {},
      path: this.$route.path
    }
  }
}
</script>

<style scoped>
.app-menu {
  flex: 1 1 auto;
}
</style>
