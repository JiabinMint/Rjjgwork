package com.example.demo.commom;

import com.alibaba.csp.sentinel.slots.block.BlockException;
import com.example.demo.entity.BookWithUser;
import com.example.demo.entity.User;

/**
 * Sentinel 被限流后的兜底返回。
 *
 * <p>方法签名必须和被保护的原始方法"参数列表 + BlockException"完全一致，否则不生效。
 * 返回统一的 Result 结构，前端拿到 code="429" 后提示"系统繁忙"，而不是抛 500。
 */
public final class SentinelBlockHandlers {

    private SentinelBlockHandlers() {
    }

    /** 对应 BookController#findPage 的 5 个参数 */
    public static Result<?> bookList(Integer pageNum, Integer pageSize,
                                     String search1, String search2, String search3,
                                     BlockException ex) {
        return Result.error("429", "当前查询人数较多，请稍后再试");
    }

    /** 对应 UserController#login 的 1 个参数 */
    public static Result<?> login(User user, BlockException ex) {
        return Result.error("429", "登录请求过于频繁，请稍后再试");
    }

    public static Result<?> loan(int bookId, User reader, BlockException ex) {
        return Result.error("429", "当前借还请求较多，请稍后重试");
    }

    public static Result<?> renew(BookWithUser loan, User reader, BlockException ex) {
        return Result.error("429", "当前借还请求较多，请稍后重试");
    }
}
