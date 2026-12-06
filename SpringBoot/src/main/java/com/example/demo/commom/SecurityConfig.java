package com.example.demo.commom;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;

import javax.annotation.Resource;
import javax.servlet.http.HttpServletResponse;
import java.util.Arrays;
import java.util.HashMap;
import java.util.Map;

/**
 * Spring Security 配置
 *
 * <p>核心思路：**无状态 JWT 认证**，不用 session、不开表单登录、关掉 CSRF。
 *
 * <p>授权规则（从具体到宽泛，顺序不能乱）：
 * <ol>
 *   <li>登录、注册、静态资源、前端路由、actuator → 放行</li>
 *   <li>图书/用户的增删改 → 仅管理员（ROLE_ADMIN）</li>
 *   <li>其余 /api/** → 登录即可访问</li>
 *   <li>其他路径（404 页等）→ 放行，避免把 404 变成 401</li>
 * </ol>
 *
 * <p>未登录返回 401，权限不足返回 403，响应体仍然是统一的 {@code Result} 结构，
 * 前端可以按 code 统一处理，不用去猜 Spring 默认的错误页。
 */
@Configuration
@EnableWebSecurity
public class SecurityConfig {

    @Resource
    private JwtAuthenticationFilter jwtAuthenticationFilter;

    private final ObjectMapper objectMapper = new ObjectMapper();

    /** 无需登录即可访问的路径 */
    private static final String[] PUBLIC_PATHS = {
            // 认证入口
            "/api/user/login",
            "/api/user/register",
            // 公开业务配置（借阅期限、可借本数），登录页不需要 token 也能取
            "/api/config/public",
            // 监控端点（Prometheus 抓取用；生产环境应加内网限制）
            "/actuator/**",
            // 静态资源
            "/", "/index.html", "/favicon.ico",
            "/js/**", "/css/**", "/img/**", "/fonts/**",
            // 前端 history 路由（由 SpaController 转发回 index.html）
            "/login", "/register", "/dashboard", "/book", "/user",
            "/person", "/password", "/lendrecord", "/bookwithuser", "/monitoring",
            // 错误页，避免 404 被吞成 401
            "/error"
    };

    @Bean
    public SecurityFilterChain filterChain(HttpSecurity http) throws Exception {
        http
                .csrf().disable()
                .cors().and()
                .sessionManagement().sessionCreationPolicy(SessionCreationPolicy.STATELESS)
                .and()
                .authorizeRequests()
                // 1. 公开路径
                .antMatchers(PUBLIC_PATHS).permitAll()
                .antMatchers(HttpMethod.POST, "/api/book/*/lend", "/api/book/*/return",
                        "/api/bookwithuser/renew").hasRole("READER")
                .antMatchers("/api/monitoring", "/api/monitoring/**").hasRole("ADMIN")
                .antMatchers(HttpMethod.PUT, "/api/book").hasRole("ADMIN")
                .antMatchers(HttpMethod.POST, "/api/book", "/api/book/deleteBatch",
                        "/api/bookwithuser", "/api/bookwithuser/**", "/api/LendRecord", "/api/LendRecord/**").hasRole("ADMIN")
                .antMatchers(HttpMethod.PUT, "/api/LendRecord/**", "/api/LendRecord1/**").hasRole("ADMIN")
                .antMatchers(HttpMethod.DELETE, "/api/book/**", "/api/LendRecord/**").hasRole("ADMIN")
                .antMatchers(HttpMethod.POST, "/api/user", "/api/user/deleteBatch").hasRole("ADMIN")
                .antMatchers(HttpMethod.DELETE, "/api/user/**").hasRole("ADMIN")
                // 3. 其余接口需要登录
                .antMatchers("/api/**").authenticated()
                // 4. 其他一律放行（未知路径仍走正常的 404）
                .anyRequest().permitAll()
                .and()
                .exceptionHandling()
                .authenticationEntryPoint((request, response, ex) ->
                        writeJson(response, HttpServletResponse.SC_UNAUTHORIZED, "401", "未登录或登录已过期，请重新登录"))
                .accessDeniedHandler((request, response, ex) ->
                        writeJson(response, HttpServletResponse.SC_FORBIDDEN, "403", "没有权限执行该操作"))
                .and()
                .addFilterBefore(jwtAuthenticationFilter, UsernamePasswordAuthenticationFilter.class);

        return http.build();
    }

    /** 允许跨域：开发时前端可能跑在 8080，打包后同源也不冲突 */
    @Bean
    public CorsConfigurationSource corsConfigurationSource() {
        CorsConfiguration config = new CorsConfiguration();
        config.setAllowedOriginPatterns(Arrays.asList("*"));
        config.setAllowedMethods(Arrays.asList("GET", "POST", "PUT", "DELETE", "OPTIONS"));
        config.setAllowedHeaders(Arrays.asList("*"));
        config.setAllowCredentials(true);
        config.setMaxAge(3600L);

        UrlBasedCorsConfigurationSource source = new UrlBasedCorsConfigurationSource();
        source.registerCorsConfiguration("/**", config);
        return source;
    }

    private void writeJson(HttpServletResponse response, int status, String code, String msg) throws java.io.IOException {
        response.setStatus(status);
        response.setContentType(MediaType.APPLICATION_JSON_VALUE);
        response.setCharacterEncoding("UTF-8");
        Map<String, Object> body = new HashMap<>();
        body.put("code", code);
        body.put("msg", msg);
        body.put("data", null);
        response.getWriter().write(objectMapper.writeValueAsString(body));
    }
}
