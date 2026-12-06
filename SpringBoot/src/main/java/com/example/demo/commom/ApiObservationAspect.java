package com.example.demo.commom;

import io.micrometer.core.instrument.MeterRegistry;
import io.micrometer.core.instrument.Timer;
import org.aspectj.lang.ProceedingJoinPoint;
import org.aspectj.lang.annotation.Around;
import org.aspectj.lang.annotation.Aspect;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;
import org.springframework.web.servlet.HandlerMapping;

import javax.servlet.http.HttpServletRequest;
import java.util.concurrent.TimeUnit;

@Aspect
@Component
@Order(0)
public class ApiObservationAspect {
    private static final Logger log = LoggerFactory.getLogger(ApiObservationAspect.class);
    private final MeterRegistry registry;

    public ApiObservationAspect(MeterRegistry registry) {
        this.registry = registry;
    }

    @Around("within(com.example.demo.controller..*) && @within(org.springframework.web.bind.annotation.RestController)")
    public Object observe(ProceedingJoinPoint invocation) throws Throwable {
        ServletRequestAttributes context = (ServletRequestAttributes) RequestContextHolder.getRequestAttributes();
        if (context == null) {
            return invocation.proceed();
        }

        HttpServletRequest request = context.getRequest();
        String path = String.valueOf(request.getAttribute(HandlerMapping.BEST_MATCHING_PATTERN_ATTRIBUTE));
        String method = request.getMethod();
        long start = System.nanoTime();
        String outcome = "error";
        try {
            Object result = invocation.proceed();
            if (result instanceof Result && "429".equals(((Result<?>) result).getCode())) {
                outcome = "limited";
            } else {
                outcome = !(result instanceof Result) || "0".equals(((Result<?>) result).getCode())
                        ? "success" : "rejected";
            }
            return result;
        } finally {
            long elapsed = System.nanoTime() - start;
            Timer.builder("library.api")
                    .description("Time spent in library REST controllers")
                    .tags("uri", path, "method", method, "outcome", outcome)
                    .register(registry).record(elapsed, TimeUnit.NANOSECONDS);
            log.info("api method={} route={} page={} size={} outcome={} elapsedMs={}",
                    method, path, safeNumber(request.getParameter("pageNum")), safeNumber(request.getParameter("pageSize")),
                    outcome, TimeUnit.NANOSECONDS.toMillis(elapsed));
        }
    }

    private String safeNumber(String value) {
        return value != null && value.matches("[0-9]{1,6}") ? value : "-";
    }
}
