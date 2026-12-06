package com.example.demo.commom;

import com.alibaba.csp.sentinel.annotation.aspectj.SentinelResourceAspect;
import com.alibaba.csp.sentinel.slots.block.RuleConstant;
import com.alibaba.csp.sentinel.slots.block.flow.FlowRule;
import com.alibaba.csp.sentinel.slots.block.flow.FlowRuleManager;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import java.util.ArrayList;
import java.util.List;

/**
 * Sentinel 限流规则
 *
 * <p>阈值不写在这里，由 {@link LibraryConfig} 从 Nacos 读进来后传进来。
 * 配置变更时 {@code LibraryConfig#onConfigChanged} 会回调 {@link #applyRules}，不用重启。
 */
@Configuration
public class SentinelConfig {

    private static final Logger log = LoggerFactory.getLogger(SentinelConfig.class);

    @Bean
    public SentinelResourceAspect sentinelResourceAspect() {
        return new SentinelResourceAspect();
    }

    /** 加载/重载限流规则（由 LibraryConfig 在启动和配置变更时调用，避免双向依赖） */
    public void applyRules(int bookQps, int loginQps, int loanQps) {
        List<FlowRule> rules = new ArrayList<>();

        FlowRule bookRule = new FlowRule();
        bookRule.setResource("book:list");
        bookRule.setGrade(RuleConstant.FLOW_GRADE_QPS);
        bookRule.setCount(bookQps);
        rules.add(bookRule);

        FlowRule loginRule = new FlowRule();
        loginRule.setResource("user:login");
        loginRule.setGrade(RuleConstant.FLOW_GRADE_QPS);
        loginRule.setCount(loginQps);
        rules.add(loginRule);

        FlowRule loanRule = new FlowRule();
        loanRule.setResource("book:loan");
        loanRule.setGrade(RuleConstant.FLOW_GRADE_QPS);
        loanRule.setCount(loanQps);
        rules.add(loanRule);

        FlowRuleManager.loadRules(rules);

        log.info("Sentinel 限流规则已加载: book:list={} QPS, user:login={} QPS, book:loan={} QPS", bookQps, loginQps, loanQps);
    }
}
