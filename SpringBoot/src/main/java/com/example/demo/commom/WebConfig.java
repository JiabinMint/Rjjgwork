package com.example.demo.commom;

import org.springframework.context.annotation.Configuration;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.config.annotation.PathMatchConfigurer;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

/**
 * 统一给所有 RestController 的接口加上 /api 前缀。
 * 前端 request.js 里 axios 的 baseURL 是 "/api"（开发时靠 vue.config.js 的 proxy 转发，
 * 打包进 jar 后没有代理，只会直接请求 /api/xxx，因此后端需要真实提供 /api 前缀）。
 */
@Configuration
public class WebConfig implements WebMvcConfigurer {

    @Override
    public void configurePathMatch(PathMatchConfigurer configurer) {
        configurer.addPathPrefix("/api", c -> c.isAnnotationPresent(RestController.class));
    }
}
