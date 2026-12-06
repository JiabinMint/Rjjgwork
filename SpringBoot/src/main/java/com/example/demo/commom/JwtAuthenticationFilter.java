package com.example.demo.commom;

import com.auth0.jwt.JWT;
import com.auth0.jwt.algorithms.Algorithm;
import com.example.demo.entity.User;
import com.example.demo.mapper.UserMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.web.authentication.WebAuthenticationDetailsSource;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import javax.annotation.Resource;
import javax.servlet.FilterChain;
import javax.servlet.ServletException;
import javax.servlet.http.HttpServletRequest;
import javax.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.util.Collections;

/**
 * JWT 认证过滤器
 *
 * <p>流程：
 * <ol>
 *   <li>从请求头取 token（支持 {@code token: xxx} 和 {@code Authorization: Bearer xxx} 两种写法）</li>
 *   <li>解出 audience 得到 userId，查库拿用户</li>
 *   <li>用该用户密码作为密钥**验签**（原 TokenUtils 只 decode 不验签，等于谁都能伪造）</li>
 *   <li>验签通过则写入 SecurityContext，角色为 ROLE_ADMIN / ROLE_READER</li>
 * </ol>
 *
 * <p>取不到或校验失败都不直接返回错误，只是不设置认证信息，
 * 后续由 Security 的授权规则决定是 401 还是放行（登录、注册这类接口无需 token）。
 */
@Component
public class JwtAuthenticationFilter extends OncePerRequestFilter {

    private static final Logger log = LoggerFactory.getLogger(JwtAuthenticationFilter.class);

    private static final String HEADER_TOKEN = "token";
    private static final String HEADER_AUTH = "Authorization";
    private static final String BEARER = "Bearer ";

    @Resource
    private UserMapper userMapper;

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response,
                                    FilterChain chain) throws ServletException, IOException {
        try {
            if (SecurityContextHolder.getContext().getAuthentication() == null) {
                String token = resolveToken(request);
                if (token != null) {
                    authenticate(token, request);
                }
            }
        } catch (Exception e) {
            // 任何异常都按"未认证"处理，交给后续的授权规则
            log.debug("token 解析失败: {}", e.getMessage());
            SecurityContextHolder.clearContext();
        }
        chain.doFilter(request, response);
    }

    private String resolveToken(HttpServletRequest request) {
        String token = request.getHeader(HEADER_TOKEN);
        if (token != null && !token.trim().isEmpty()) {
            return token.trim();
        }
        String auth = request.getHeader(HEADER_AUTH);
        if (auth != null && auth.startsWith(BEARER)) {
            return auth.substring(BEARER.length()).trim();
        }
        return null;
    }

    private void authenticate(String token, HttpServletRequest request) {
        String audience = JWT.decode(token).getAudience().get(0);
        Integer userId = Integer.valueOf(audience);
        User user = userMapper.selectById(userId);
        if (user == null) {
            return;
        }
        // 真正验签：签名密钥是该用户的密码，篡改 token 或换用户都会失败
        JWT.require(Algorithm.HMAC256(user.getPassword())).build().verify(token);

        String role = (user.getRole() != null && user.getRole() == 1) ? "ROLE_ADMIN" : "ROLE_READER";
        UsernamePasswordAuthenticationToken authentication = new UsernamePasswordAuthenticationToken(
                user, null, Collections.singletonList(new SimpleGrantedAuthority(role)));
        authentication.setDetails(new WebAuthenticationDetailsSource().buildDetails(request));
        SecurityContextHolder.getContext().setAuthentication(authentication);
    }
}
