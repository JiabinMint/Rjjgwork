<template>
  <header class="app-header">
    <div class="brand">
      <div class="brand-mark">
        <img :src="imgUrl" alt="logo">
      </div>
      <div class="brand-text">
        <span class="brand-title">图书馆管理系统</span>
        <span class="brand-sub">Library Management</span>
      </div>
    </div>

    <div class="header-right">
      <span class="header-date">{{ today }}</span>
      <div class="header-divider"></div>
      <el-dropdown trigger="click">
        <span class="user-chip">
          <span class="user-avatar">{{ initial }}</span>
          <span class="user-meta">
            <span class="user-name">{{ user.nickName || user.username || '未登录' }}</span>
            <span class="user-role">{{ user.role == 1 ? '管理员 · ADMIN' : '读者 · READER' }}</span>
          </span>
          <el-icon><arrow-down/></el-icon>
        </span>
        <template #dropdown>
          <el-dropdown-menu>
            <el-dropdown-item @click="$router.push('/person')">个人信息</el-dropdown-item>
            <el-dropdown-item @click="$router.push('/password')">修改密码</el-dropdown-item>
            <el-dropdown-item divided @click="exit">退出系统</el-dropdown-item>
          </el-dropdown-menu>
        </template>
      </el-dropdown>
    </div>
  </header>
</template>

<script>
import {ElMessage} from "element-plus";

const WEEK = ['周日', '周一', '周二', '周三', '周四', '周五', '周六']

export default {
  name: "Header",
  data() {
    return {
      user: {},
      imgUrl: require("../assets/icon/login.png"),
      today: ''
    }
  },
  created() {
    const userStr = sessionStorage.getItem("user") || "{}"
    this.user = JSON.parse(userStr)
    const d = new Date()
    this.today = `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日 ${WEEK[d.getDay()]}`
  },
  computed: {
    initial() {
      const name = this.user.nickName || this.user.username || '读'
      return String(name).trim().charAt(0).toUpperCase()
    }
  },
  methods: {
    exit() {
      sessionStorage.removeItem("user")
      this.$router.push("/login")
      ElMessage.success("退出系统成功")
    }
  }
}
</script>
