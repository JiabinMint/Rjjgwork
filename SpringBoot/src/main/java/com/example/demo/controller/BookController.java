package com.example.demo.controller;

import com.alibaba.csp.sentinel.annotation.SentinelResource;
import com.example.demo.commom.Result;
import com.example.demo.commom.SentinelBlockHandlers;
import com.example.demo.entity.Book;
import com.example.demo.entity.User;
import com.example.demo.service.BookService;
import com.example.demo.service.LoanService;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import javax.annotation.Resource;
import java.util.List;

/**
 * 图书接口
 *
 * <p>缓存放在 {@link BookService}，限流放在这里：
 * Sentinel 拦截的是"每一次 HTTP 请求"，如果和缓存都写在同一层，
 * 缓存命中会直接返回、绕过 Sentinel，限流就会失真。
 */
@RestController
@RequestMapping("/book")
public class BookController {

    @Resource
    private BookService bookService;

    @Resource
    private LoanService loanService;

    @PostMapping("/{id}/lend")
    @SentinelResource(value = "book:loan", blockHandler = "loan", blockHandlerClass = SentinelBlockHandlers.class)
    public Result<?> lend(@PathVariable int id, @AuthenticationPrincipal User reader) {
        return loanService.lend(id, reader);
    }

    @PostMapping("/{id}/return")
    @SentinelResource(value = "book:loan", blockHandler = "loan", blockHandlerClass = SentinelBlockHandlers.class)
    public Result<?> returnBook(@PathVariable int id, @AuthenticationPrincipal User reader) {
        return loanService.returnBook(id, reader);
    }

    @PostMapping
    public Result<?> save(@RequestBody Book book) {
        bookService.save(book);
        return Result.success();
    }

    @PutMapping
    public Result<?> update(@RequestBody Book book) {
        bookService.update(book);
        return Result.success();
    }

    // 批量删除
    @PostMapping("/deleteBatch")
    public Result<?> deleteBatch(@RequestBody List<Integer> ids) {
        bookService.deleteBatch(ids);
        return Result.success();
    }

    @DeleteMapping("/{id}")
    public Result<?> delete(@PathVariable Long id) {
        bookService.delete(id);
        return Result.success();
    }

    @GetMapping("/{id:\\d+}")
    public Result<?> detail(@PathVariable int id) {
        Book book = bookService.detail(id);
        return book == null ? Result.error("404", "图书不存在") : Result.success(book);
    }

    @GetMapping
    @SentinelResource(value = "book:list",
            blockHandler = "bookList", blockHandlerClass = SentinelBlockHandlers.class)
    public Result<?> findPage(@RequestParam(defaultValue = "1") Integer pageNum,
                              @RequestParam(defaultValue = "10") Integer pageSize,
                              @RequestParam(defaultValue = "") String search1,
                              @RequestParam(defaultValue = "") String search2,
                              @RequestParam(defaultValue = "") String search3) {
        return bookService.page(pageNum, pageSize, search1, search2, search3);
    }
}
