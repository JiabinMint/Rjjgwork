package com.example.demo.service;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.baomidou.mybatisplus.core.toolkit.StringUtils;
import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.baomidou.mybatisplus.extension.plugins.pagination.Page;
import com.example.demo.commom.Result;
import com.example.demo.entity.Book;
import com.example.demo.mapper.BookMapper;
import org.springframework.cache.annotation.CacheEvict;
import org.springframework.cache.annotation.Cacheable;
import org.springframework.stereotype.Service;

import javax.annotation.Resource;
import java.util.List;

/**
 * 图书业务层
 *
 * <p>把缓存放在这一层，而不是 Controller 上。原因：
 * <ul>
 *   <li>缓存命中时 Controller 方法照样会被调用 → Sentinel 能统计到每一次请求，
 *       限流才准确（如果缓存和 Sentinel 都在 Controller 上，缓存命中会绕过 Sentinel）</li>
 *   <li>Controller 只负责接参数、返结果，业务与缓存策略都在 Service</li>
 * </ul>
 */
@Service
public class BookService {

    @Resource
    private BookMapper bookMapper;

    /**
     * 分页查询：结果进 Redis 缓存，key 由分页参数 + 三个搜索条件组成。
     * 同一组条件在 TTL（60 秒）内重复查询直接走缓存。
     */
    @Cacheable(cacheNames = "bookPage",
            key = "#pageNum + ':' + #pageSize + ':' + #search1 + ':' + #search2 + ':' + #search3")
    public Result<?> page(Integer pageNum, Integer pageSize,
                          String search1, String search2, String search3) {
        LambdaQueryWrapper<Book> wrappers = Wrappers.<Book>lambdaQuery();
        if (StringUtils.isNotBlank(search1)) {
            wrappers.like(Book::getIsbn, search1);
        }
        if (StringUtils.isNotBlank(search2)) {
            wrappers.like(Book::getName, search2);
        }
        if (StringUtils.isNotBlank(search3)) {
            wrappers.like(Book::getAuthor, search3);
        }
        Page<Book> bookPage = bookMapper.selectPage(new Page<>(pageNum, pageSize), wrappers);
        return Result.success(bookPage);
    }

    @Cacheable(cacheNames = "bookDetail", key = "#id", unless = "#result == null")
    public Book detail(int id) {
        return bookMapper.selectById(id);
    }

    /** 图书写入后使列表、详情和看板库存快照失效。 */
    @CacheEvict(cacheNames = {"bookPage", "bookDetail", "dashboardStats"}, allEntries = true)
    public void save(Book book) {
        bookMapper.insert(book);
    }

    @CacheEvict(cacheNames = {"bookPage", "bookDetail", "dashboardStats"}, allEntries = true)
    public void update(Book book) {
        bookMapper.updateById(book);
    }

    @CacheEvict(cacheNames = {"bookPage", "bookDetail", "dashboardStats"}, allEntries = true)
    public void deleteBatch(List<Integer> ids) {
        bookMapper.deleteBatchIds(ids);
    }

    @CacheEvict(cacheNames = {"bookPage", "bookDetail", "dashboardStats"}, allEntries = true)
    public void delete(Long id) {
        bookMapper.deleteById(id);
    }
}
