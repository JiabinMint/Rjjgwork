package com.example.demo.commom;

import org.slf4j.MDC;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;

import javax.servlet.Filter;
import javax.servlet.FilterChain;
import javax.servlet.ServletException;
import javax.servlet.ServletRequest;
import javax.servlet.ServletResponse;
import javax.servlet.http.HttpServletRequest;
import javax.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.util.UUID;

/**
 * 给每个请求生成一个 traceId 放进 MDC，日志里通过 %X{traceId} 打出来。
 * 一次请求打出来的所有日志都能用同一个 traceId 串起来；前端也可以在响应头里拿到它，方便报障定位。
 */
@Component
@Order(Ordered.HIGHEST_PRECEDENCE)
public class TraceIdFilter implements Filter {

    private static final String MDC_KEY = "traceId";
    private static final String HEADER = "X-Trace-Id";

    @Override
    public void doFilter(ServletRequest request, ServletResponse response, FilterChain chain)
            throws IOException, ServletException {

        String traceId = null;
        if (request instanceof HttpServletRequest) {
            // 支持上游（Nginx / 网关）透传，便于跨服务串联
            traceId = ((HttpServletRequest) request).getHeader(HEADER);
        }
        if (traceId == null || traceId.trim().length() < 8) {
            traceId = UUID.randomUUID().toString().replace("-", "").substring(0, 16);
        }

        MDC.put(MDC_KEY, traceId);
        try {
            if (response instanceof HttpServletResponse) {
                ((HttpServletResponse) response).setHeader(HEADER, traceId);
            }
            chain.doFilter(request, response);
        } finally {
            MDC.remove(MDC_KEY);
        }
    }
}
