<template>
  <div class="auth-page">
    <!-- 左侧品牌区 -->
    <section class="auth-visual">
      <div class="auth-brand">
        <div class="brand-mark">
          <img :src="imgUrl" alt="logo">
        </div>
        <div class="brand-text">
          <span class="brand-title">图书馆管理系统</span>
          <span class="brand-sub">Library Management</span>
        </div>
      </div>

      <div class="auth-quote">藏之名山，<br>传之<em>其人</em>。</div>
      <p class="auth-desc">检索馆藏、办理借阅、跟踪归还 —— 让每一本书的流转都有迹可循。</p>

      <div class="auth-meta">
        <div>
          <span class="num">馆藏</span>
          <span class="lbl">Collection</span>
        </div>
        <div>
          <span class="num">流通</span>
          <span class="lbl">Circulation</span>
        </div>
        <div>
          <span class="num">阅览</span>
          <span class="lbl">Reading</span>
        </div>
      </div>
    </section>

    <!-- 右侧表单区 -->
    <section class="auth-panel">
      <el-form ref="form" :model="form" :rules="rules" class="auth-card">
        <h2 class="auth-title">欢迎回来</h2>
        <p class="auth-subtitle">SIGN IN TO YOUR LIBRARY ACCOUNT</p>

        <el-form-item prop="username">
          <el-input v-model="form.username" placeholder="用户名" clearable>
            <template #prefix>
              <el-icon><user/></el-icon>
            </template>
          </el-input>
        </el-form-item>

        <el-form-item prop="password">
          <el-input v-model="form.password" placeholder="密码" clearable show-password>
            <template #prefix>
              <el-icon><lock/></el-icon>
            </template>
          </el-input>
        </el-form-item>

        <el-form-item>
          <div class="auth-code-row">
            <el-input v-model="form.validCode" placeholder="请输入验证码"></el-input>
            <ValidCode @input="createValidCode" width="118px" height="46px"/>
          </div>
        </el-form-item>

        <el-form-item>
          <el-button class="auth-submit" type="primary" @click="login">登 录</el-button>
        </el-form-item>

        <div class="auth-link">
          还没有账号？<span class="link" @click="$router.push('/register')">立即注册</span>
        </div>
      </el-form>
    </section>
  </div>
</template>

<script>
import request from "../utils/request";
import {ElMessage} from "element-plus";
import ValidCode from "../components/Validate";

export default {
  name: "Login",
  components: {
    ValidCode
  },
  data() {
    return {
      validCode: '', //通过valicode获取的验证码
      form: {},
      imgUrl: require("../assets/icon/login.png"),
      rules: {
        username: [
          {
            required: true,
            message: '请输入用户名',
            trigger: 'blur',
          }
        ],
        password: [
          {
            required: true,
            message: '请输入密码',
            trigger: 'blur',
          }
        ]

      }

    }
  },
  methods: {
    createValidCode(data) {
      this.validCode = data
    },
    login() {
      this.$refs['form'].validate((valid) => {
        if (valid) {
          if (!this.form.validCode) {
            ElMessage.error("请填写验证码")
            return
          }
          if (this.form.validCode.toLowerCase() !== this.validCode.toLowerCase()) {
            ElMessage.error("验证码错误")
            return
          }

          request.post("user/login", this.form).then(res => {
            if (res.code == 0) {
              ElMessage.success("登录成功")
              sessionStorage.setItem("user", JSON.stringify(res.data))//缓存用户信息
              this.$router.push("/dashboard")
            } else {
              ElMessage.error(res.msg)
            }
          })
        }
      })

    }
  }
}
</script>
