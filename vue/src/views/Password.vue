<template>
  <div class="panelless">
    <el-card class="pwd-card">
      <div class="pwd-head">
        <h3>更新登录密码</h3>
        <p>为保障账号安全，修改成功后需要重新登录</p>
      </div>
      <el-form
          ref="form"
          :model="form"
          status-icon
          :rules="rules"
          label-width="100px"
          class="demo-ruleForm"
      >
        <el-form-item label="老密码" prop="password2">
          <el-input
              v-model="form.password2"
              type="password"
              autocomplete="off"
          ></el-input>
        </el-form-item>
        <el-form-item label="新密码" prop="password">
          <el-input
              v-model="form2.password"
              type="password"
              autocomplete="off"
          ></el-input>
        </el-form-item>
        <el-form-item label="确认新密码" prop="checkpassword">
          <el-input
              v-model="form.checkpassword"
              type="password"
              autocomplete="off"
          ></el-input>
        </el-form-item>
        <el-form-item>
          <div class="pwd-actions">
            <el-button type="primary" @click="submitForm">提 交</el-button>
            <el-button @click="resetForm('form')">重 置</el-button>
          </div>
        </el-form-item>
      </el-form>
    </el-card>
  </div>
</template>

<script>
import request from "../utils/request";
import {ElMessage} from "element-plus";

export default {
  name: "Password",
  data() {
    const validatePass2 = (rule, value, callback) => {
      if (value == '') {
        callback(new Error('请输入老密码'))
      } else {
        if (this.form.password2 !== this.form.truepassword) {
          callback(new Error('密码错误'))
        }
        callback()
      }
    }
    const validatePass = (rule, value, callback) => {
      if (value === '') {
        callback(new Error('请输入新密码'))
      } else {
        // if (this.form2.password !== '') {
        //   this.$refs.form.validateField('newPass')
        // }
        callback()
      }
    }
    const validatePass3 = (rule, value, callback) => {
      if (value === '') {
        callback(new Error('请再次输入密码'))
      } else if (value !== this.form2.password) {
        callback(new Error("两次输入密码不匹配"))
      } else {
        callback()
      }
    }
    return {
      form: {
        password2: '',
        checkpassword: '',
        truepassword:'',
      },
      form2:{
        password:'',
        id:0
      },
      rules: {
        password: [{ validator: validatePass, trigger: 'blur' ,required: true}],
        checkpassword: [{ validator: validatePass3, trigger: 'blur',required: true,}],
        password2: [{ validator: validatePass2, trigger: 'blur',required: true,}],
      },
    }
  },
  created() {
    let user = JSON.parse(sessionStorage.getItem("user"))
    this.form.truepassword = user.password
    this.form2.id = user.id

  },
  methods: {
    submitForm() {
      this.$refs['form'].validate((valid) => {
        if (valid) {

          request.put("/user", this.form2).then(res => {
            if (res.code == 0) {
              ElMessage.success("密码修改成功,请重新登录")
              sessionStorage.removeItem("user")//清空缓存的用户信息
              this.$router.push("/login")//跳转登录界面
            } else {
              ElMessage.error(res.msg)
            }
          })
        }
      })
    },
    resetForm(formName) {
      this.$refs[formName].resetFields()
    },
  },
}
</script>

<style scoped>
.pwd-card {
  max-width: 660px;
  margin: 0 auto;
  border-radius: 16px;
  border: 1px solid var(--line, #E6E1D6);
}

.pwd-card :deep(.el-card__body) {
  padding: 6px 34px 30px;
}

.pwd-head {
  padding: 22px 0 16px;
  margin-bottom: 26px;
  border-bottom: 1px solid #F3F0E9;
}

.pwd-head h3 {
  font-family: "Noto Serif SC", "Songti SC", Georgia, serif;
  font-size: 18px;
  font-weight: 600;
  letter-spacing: .06em;
  color: #0F2E28;
}

.pwd-head p {
  margin-top: 7px;
  font-size: 12.5px;
  color: #6F7D77;
  letter-spacing: .02em;
}

.pwd-actions {
  display: flex;
  gap: 12px;
  width: 100%;
}

.pwd-actions .el-button {
  flex: 1;
  height: 40px;
  letter-spacing: .24em;
  margin-left: 0;
}
</style>
