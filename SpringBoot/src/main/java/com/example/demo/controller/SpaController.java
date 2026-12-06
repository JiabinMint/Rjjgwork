package com.example.demo.controller;

import org.springframework.stereotype.Controller;
import org.springframework.web.bind.annotation.GetMapping;

/**
 * 前端使用 HTML5 history 路由（createWebHistory），
 * 直接在浏览器刷新 /login、/dashboard 等地址时，请求会打到后端并 404。
 * 这里把这些前端路由转发回 index.html，交给 Vue Router 处理。
 */
@Controller
public class SpaController {

    @GetMapping({"/login", "/register", "/dashboard", "/book", "/user",
            "/person", "/password", "/lendrecord", "/bookwithuser", "/monitoring"})
    public String forwardToIndex() {
        return "forward:/index.html";
    }
}
