import axios from 'axios'
import router from "../router";
import { ElMessage } from 'element-plus'

const request = axios.create({
    baseURL: '/api',
    timeout: 5000
})

// 从 sessionStorage 里取当前登录用户（登录成功时整个 user 对象被缓存，其中含 token）
function currentUser() {
    try {
        return JSON.parse(sessionStorage.getItem("user") || "{}")
    } catch (e) {
        return {}
    }
}

// request 拦截器：统一带 token
request.interceptors.request.use(config => {
    config.headers['Content-Type'] = 'application/json;charset=utf-8';

    const user = currentUser()
    if (user.token) {
        // 后端支持 token 头和 Authorization: Bearer 两种写法，这里用前者
        config.headers['token'] = user.token
    }

    // 没有登录态直接踢回登录页（登录/注册接口本身不经过这里的问题下面单独处理）
    if (!user.token && !config.url.startsWith('/user/login') && !config.url.startsWith('/user/register')) {
        router.push("/login")
    }
    return config
}, error => {
    return Promise.reject(error)
});

// response 拦截器
request.interceptors.response.use(
    response => {
        let res = response.data;
        // 如果是返回的文件
        if (response.config.responseType === 'blob') {
            return res
        }
        // 兼容服务端返回的字符串数据
        if (typeof res === 'string') {
            res = res ? JSON.parse(res) : res
        }
        return res;
    },
    error => {
        const status = error.response && error.response.status
        if (status === 401) {
            // token 过期或被伪造：清掉登录态，回登录页
            sessionStorage.removeItem("user")
            ElMessage.error('登录已过期，请重新登录')
            router.push("/login")
        } else if (status === 403) {
            ElMessage.error('没有权限执行该操作')
        } else {
            console.log('err' + error)
        }
        return Promise.reject(error)
    }
)


export default request
