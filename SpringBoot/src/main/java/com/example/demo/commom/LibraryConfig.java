package com.example.demo.commom;

import com.alibaba.nacos.api.config.annotation.NacosConfigListener;
import com.alibaba.nacos.api.config.annotation.NacosValue;
import com.alibaba.nacos.spring.context.annotation.config.NacosPropertySource;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

import javax.annotation.PostConstruct;
import javax.annotation.Resource;
import java.io.StringReader;
import java.util.Properties;

/**
 * 业务配置（来自 Nacos 配置中心）
 *
 * <p>dataId = library-system.properties, group = DEFAULT_GROUP，配置项：
 * <pre>
 *   library.sentinel.book-qps=20     图书列表 QPS 上限
 *   library.sentinel.login-qps=10    登录接口 QPS 上限
 *   library.lend.days=30             借阅期限（天）
 *   library.lend.max-per-user=3      单个读者同时可借本数
 * </pre>
 *
 * <p>启动时由 {@code @NacosValue} 注入；配置变更时监听器重新解析内容并同步给 Sentinel。
 * 监听器里直接解析 content 而不是等 @NacosValue 刷新——实测监听器执行更早，等不到新值。
 */
@Component
@NacosPropertySource(dataId = LibraryConfig.DATA_ID, groupId = LibraryConfig.GROUP, autoRefreshed = true)
public class LibraryConfig {

    private static final Logger log = LoggerFactory.getLogger(LibraryConfig.class);

    public static final String DATA_ID = "library-system.properties";
    public static final String GROUP = "DEFAULT_GROUP";

    public static final String KEY_BOOK_QPS = "library.sentinel.book-qps";
    public static final String KEY_LOGIN_QPS = "library.sentinel.login-qps";
    public static final String KEY_LEND_DAYS = "library.lend.days";
    public static final String KEY_MAX_PER_USER = "library.lend.max-per-user";

    @NacosValue("${library.sentinel.book-qps}")
    private int bookQps;

    @NacosValue("${library.sentinel.login-qps}")
    private int loginQps;

    @NacosValue("${library.sentinel.loan-qps:15}")
    private int loanQps = 15;

    @NacosValue("${library.lend.days}")
    private int lendDays;

    @NacosValue("${library.lend.max-per-user}")
    private int maxPerUser;

    @Resource
    private SentinelConfig sentinelConfig;

    /** 启动时把 Nacos 上的阈值交给 Sentinel（单向依赖：LibraryConfig → SentinelConfig） */
    @PostConstruct
    public void initFlowRules() {
        sentinelConfig.applyRules(bookQps, loginQps, loanQps);
    }

    /** Nacos 配置变更：直接按回调内容更新，再让 Sentinel 重载规则 */
    @NacosConfigListener(dataId = DATA_ID, groupId = GROUP)
    public void onConfigChanged(String content) throws Exception {
        Properties props = new Properties();
        props.load(new StringReader(content));

        bookQps = Integer.parseInt(props.getProperty(KEY_BOOK_QPS).trim());
        loginQps = Integer.parseInt(props.getProperty(KEY_LOGIN_QPS).trim());
        loanQps = Integer.parseInt(props.getProperty("library.sentinel.loan-qps", "15").trim());
        lendDays = Integer.parseInt(props.getProperty(KEY_LEND_DAYS).trim());
        maxPerUser = Integer.parseInt(props.getProperty(KEY_MAX_PER_USER).trim());

        log.info("Nacos 配置变更: bookQps={}, loginQps={}, lendDays={}, maxPerUser={}",
                bookQps, loginQps, lendDays, maxPerUser);
        sentinelConfig.applyRules(bookQps, loginQps, loanQps);
    }

    public int getBookQps() {
        return bookQps;
    }

    public int getLoginQps() {
        return loginQps;
    }

    /** 借阅期限（天），前端算应还日期用 */
    public int getLendDays() {
        return lendDays;
    }

    /** 单个读者同时可借本数，超过则拒绝借书 */
    public int getMaxPerUser() {
        return maxPerUser;
    }
}
