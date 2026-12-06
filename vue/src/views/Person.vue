<template>
  <div class="panelless">
    <el-card class="profile-card">
      <div class="profile-head">
        <h3>账号资料</h3>
        <p>信息将用于借阅登记与通知，请保持准确</p>
      </div>
      <el-form :model="form" ref="form" label-width="80px">
        <el-form-item label="用户名">
          <el-input v-model="form.username" disabled></el-input>
        </el-form-item>
        <el-form-item label="姓名">
          <el-input v-model="form.nickName"></el-input>
        </el-form-item>
        <el-form-item label="权限">
            <span v-if="form.role==1" class="role-badge">管理员</span>
            <span v-if="form.role==2" class="role-badge">读者</span>
        </el-form-item>
        <el-form-item label="电话号码">
          <el-input v-model="form.phone"></el-input>
        </el-form-item>
        <el-form-item label="性别">
          <div>
            <el-radio v-model="form.sex" label="男">男</el-radio>
            <el-radio v-model="form.sex" label="女">女</el-radio>
          </div>
        </el-form-item>
        <el-form-item label="地址">
          <el-input type="textarea" v-model="form.address"></el-input>
        </el-form-item>
      </el-form>
      <div class="profile-actions">
        <el-button type="primary" @click="update">保 存</el-button>
      </div>
    </el-card>
  </div>
</template>

<script>
import request from "@/utils/request";
import {ElMessage} from "element-plus";

export default {
  name: "Person",
  data() {
    return {
      form: {}
    }
  },
  created() {
    let str = sessionStorage.getItem("user") || "{}"
    this.form = JSON.parse(str)
  },
  methods: {
    update() {
      request.put("/user", this.form).then(res => {
        console.log(res)
        if (res.code === '0') {
          ElMessage.success("更新成功")
          sessionStorage.setItem("user", JSON.stringify(this.form))
          // 触发Layout更新用户信息
          this.$emit("userInfo")
        } else {
          ElMessage.error(res.msg)
        }
      })

    }
  }
}
</script>

<style scoped>
.profile-card {
  max-width: 660px;
  margin: 0 auto;
  border-radius: 16px;
  border: 1px solid var(--line, #E6E1D6);
}

.profile-card :deep(.el-card__body) {
  padding: 6px 34px 30px;
}

.profile-head {
  padding: 22px 0 16px;
  margin-bottom: 22px;
  border-bottom: 1px solid #F3F0E9;
}

.profile-head h3 {
  font-family: "Noto Serif SC", "Songti SC", Georgia, serif;
  font-size: 18px;
  font-weight: 600;
  letter-spacing: .06em;
  color: #0F2E28;
}

.profile-head p {
  margin-top: 7px;
  font-size: 12.5px;
  color: #6F7D77;
  letter-spacing: .02em;
}

.role-badge {
  display: inline-block;
  padding: 3px 14px;
  border-radius: 999px;
  font-size: 12.5px;
  color: #12503F;
  background: #E7F0EC;
  border: 1px solid rgba(27, 107, 87, .16);
}

.profile-actions {
  padding-top: 6px;
  text-align: center;
}

.profile-actions .el-button {
  min-width: 148px;
  height: 40px;
  letter-spacing: .3em;
}
</style>
