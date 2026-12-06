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

      <div class="auth-quote">读书之乐，<br>在<em>知其味</em>。</div>
      <p class="auth-desc">注册后即可检索馆藏、在线借阅与归还，并随时查看自己的借阅记录。</p>

      <div class="auth-meta">
        <div>
          <span class="num">登记</span>
          <span class="lbl">Register</span>
        </div>
        <div>
          <span class="num">借阅</span>
          <span class="lbl">Borrow</span>
        </div>
        <div>
          <span class="num">归还</span>
          <span class="lbl">Return</span>
        </div>
      </div>
    </section>

    <!-- 右侧表单区 -->
    <section class="auth-panel">
      <el-form ref="form" :model="form" :rules="rules" class="auth-card">
        <h2 class="auth-title">创建账号</h2>
        <p class="auth-subtitle">CREATE YOUR LIBRARY ACCOUNT</p>

        <el-form-item prop="username">
          <el-input v-model="form.username" placeholder="用户名（2-13 位）" clearable>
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

        <el-form-item prop="confirm">
          <el-input v-model="form.confirm" placeholder="请再次确认密码" clearable show-password>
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
          <el-button class="auth-submit" type="primary" @click="register">注 册</el-button>
        </el-form-item>

        <div class="auth-link">
          已有账号？<span class="link" @click="$router.push('/login')">返回登录</span>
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
      form: {role: '2'},
      validCode: '',
      imgUrl: require("../assets/icon/login.png"),
      rules: {
        username: [
          {
            required: true,
            message: '请输入用户名',
            trigger: 'blur',
          },
          {
            min: 2,
            max: 13,
            message: '长度要求为2到13位',
            trigger: 'blur',
          },
        ],
        password: [
          {
            required: true,
            message: '请输入密码',
            trigger: 'blur',
          }
        ],
        confirm: [
          {
            required: true,
            message: "请确认密码",
            trigger: "blur"
          }
        ],
        authorize: [
          {
            required: true,
            message: "请输入注册码",
            trigger: "blur"
          }
        ],
      }
    }
  },

  methods: {
    createValidCode(data) {
      this.validCode = data
    },
    register() {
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
          if (this.form.password != this.form.confirm) {
            ElMessage.error("两次密码输入不一致")
            return
          }
          request.post("user/register", this.form).then(res => {
            if (res.code == 0) {
              ElMessage.success("注册成功")
              this.$router.push("/login")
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
