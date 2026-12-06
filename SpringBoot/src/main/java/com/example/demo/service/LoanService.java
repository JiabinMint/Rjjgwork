package com.example.demo.service;

import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.example.demo.commom.LibraryConfig;
import com.example.demo.commom.Result;
import com.example.demo.commom.LoanMetrics;
import com.example.demo.entity.Book;
import com.example.demo.entity.BookWithUser;
import com.example.demo.entity.LendRecord;
import com.example.demo.entity.User;
import com.example.demo.mapper.BookMapper;
import com.example.demo.mapper.BookWithUserMapper;
import com.example.demo.mapper.LendRecordMapper;
import com.example.demo.mapper.UserMapper;
import org.springframework.cache.annotation.CacheEvict;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.ZoneId;
import java.util.Date;

@Service
public class LoanService {
    private static final String ON_LOAN = "0";
    private static final String AVAILABLE = "1";
    private static final ZoneId LIBRARY_ZONE = ZoneId.of("Asia/Shanghai");

    private final BookMapper books;
    private final BookWithUserMapper activeLoans;
    private final LendRecordMapper history;
    private final UserMapper users;
    private final LibraryConfig config;
    private final ApplicationEventPublisher events;

    public LoanService(BookMapper books, BookWithUserMapper activeLoans, LendRecordMapper history,
                       UserMapper users, LibraryConfig config, ApplicationEventPublisher events) {
        this.books = books;
        this.activeLoans = activeLoans;
        this.history = history;
        this.users = users;
        this.config = config;
        this.events = events;
    }

    @Transactional
    @CacheEvict(cacheNames = {"bookPage", "bookDetail", "dashboardStats"}, allEntries = true)
    public Result<?> lend(int bookId, User reader) {
        // Serializing requests per reader keeps the quota correct across different books.
        if (!lockReader(reader)) {
            return Result.error("404", "读者不存在");
        }
        Book book = lockBook(bookId);
        if (book == null) {
            return Result.error("404", "图书不存在");
        }
        if (!AVAILABLE.equals(book.getStatus())) {
            return Result.error("409", "图书当前不可借阅");
        }

        Date now = new Date();
        Integer borrowed = activeLoans.selectCount(Wrappers.<BookWithUser>lambdaQuery()
                .eq(BookWithUser::getId, reader.getId()));
        if (borrowed >= config.getMaxPerUser()) {
            return Result.error("400", "最多同时借阅 " + config.getMaxPerUser() + " 本");
        }
        Integer overdue = activeLoans.selectCount(Wrappers.<BookWithUser>lambdaQuery()
                .eq(BookWithUser::getId, reader.getId()).lt(BookWithUser::getDeadtime, now));
        if (overdue > 0) {
            return Result.error("400", "在您归还逾期书籍前不能再借阅书籍");
        }

        BookWithUser loan = new BookWithUser();
        loan.setId(reader.getId());
        loan.setIsbn(book.getIsbn());
        loan.setBookName(book.getName());
        loan.setNickName(reader.getUsername());
        loan.setLendtime(now);
        loan.setDeadtime(addDays(now, config.getLendDays()));
        loan.setProlong(1);
        try {
            activeLoans.insert(loan);
        } catch (DuplicateKeyException e) {
            // The legacy active-loan table has one entry per title.
            return Result.error("409", "该书名已有在借记录");
        }

        int borrowCount = (book.getBorrownum() == null ? 0 : book.getBorrownum()) + 1;
        history.insert(historyEntry(loan, borrowCount, null));
        books.update(null, Wrappers.<Book>lambdaUpdate().eq(Book::getId, bookId)
                .set(Book::getStatus, ON_LOAN).set(Book::getBorrownum, borrowCount));
        events.publishEvent(LoanMetrics.Completed.LEND);
        return Result.success();
    }

    @Transactional
    @CacheEvict(cacheNames = {"bookPage", "bookDetail", "dashboardStats"}, allEntries = true)
    public Result<?> returnBook(int bookId, User reader) {
        if (!lockReader(reader)) {
            return Result.error("404", "读者不存在");
        }
        Book book = lockBook(bookId);
        if (book == null) {
            return Result.error("404", "图书不存在");
        }
        BookWithUser loan = lockLoan(reader.getId(), book.getIsbn());
        if (loan == null || !ON_LOAN.equals(book.getStatus())) {
            return Result.error("409", "没有可归还的本人借阅记录");
        }

        Date now = new Date();
        int borrowCount = book.getBorrownum() == null ? 0 : book.getBorrownum();
        int updated = history.update(null, Wrappers.<LendRecord>lambdaUpdate()
                .eq(LendRecord::getReaderId, reader.getId())
                .eq(LendRecord::getIsbn, book.getIsbn())
                .eq(LendRecord::getBorrownum, borrowCount)
                .eq(LendRecord::getStatus, ON_LOAN)
                .set(LendRecord::getReturnTime, now).set(LendRecord::getStatus, AVAILABLE));
        if (updated == 0) {
            // Some seed loans predate matching open history entries.
            history.insert(historyEntry(loan, borrowCount, now));
        }
        activeLoans.delete(Wrappers.<BookWithUser>lambdaQuery()
                .eq(BookWithUser::getId, reader.getId()).eq(BookWithUser::getBookName, loan.getBookName()));
        books.update(null, Wrappers.<Book>lambdaUpdate().eq(Book::getId, bookId)
                .set(Book::getStatus, AVAILABLE));
        events.publishEvent(LoanMetrics.Completed.RETURN);
        return Result.success();
    }

    @Transactional
    public Result<?> renew(String isbn, User reader) {
        if (isbn == null || isbn.trim().isEmpty()) {
            return Result.error("400", "缺少图书编号");
        }
        if (!lockReader(reader)) {
            return Result.error("404", "读者不存在");
        }
        BookWithUser loan = lockLoan(reader.getId(), isbn);
        if (loan == null || loan.getDeadtime() == null || loan.getProlong() == null || loan.getProlong() <= 0) {
            return Result.error("400", "没有可续借的本人借阅记录");
        }
        activeLoans.update(null, Wrappers.<BookWithUser>lambdaUpdate()
                .eq(BookWithUser::getId, reader.getId()).eq(BookWithUser::getBookName, loan.getBookName())
                .set(BookWithUser::getDeadtime, addDays(loan.getDeadtime(), 30))
                .set(BookWithUser::getProlong, loan.getProlong() - 1));
        return Result.success();
    }

    private boolean lockReader(User reader) {
        return users.selectOne(Wrappers.<User>lambdaQuery().select(User::getId)
                .eq(User::getId, reader.getId()).last("FOR UPDATE")) != null;
    }

    private Book lockBook(int bookId) {
        return books.selectOne(Wrappers.<Book>lambdaQuery()
                .eq(Book::getId, bookId).last("FOR UPDATE"));
    }

    private BookWithUser lockLoan(int readerId, String isbn) {
        return activeLoans.selectOne(Wrappers.<BookWithUser>lambdaQuery()
                .eq(BookWithUser::getId, readerId).eq(BookWithUser::getIsbn, isbn)
                .orderByDesc(BookWithUser::getLendtime).last("LIMIT 1 FOR UPDATE"));
    }

    private Date addDays(Date date, int days) {
        return Date.from(date.toInstant().atZone(LIBRARY_ZONE).plusDays(days).toInstant());
    }

    private LendRecord historyEntry(BookWithUser loan, int borrowCount, Date returnTime) {
        LendRecord record = new LendRecord();
        record.setReaderId(loan.getId());
        record.setIsbn(loan.getIsbn());
        record.setBookname(loan.getBookName());
        record.setLendTime(loan.getLendtime());
        record.setReturnTime(returnTime);
        record.setStatus(returnTime == null ? ON_LOAN : AVAILABLE);
        record.setBorrownum(borrowCount);
        return record;
    }
}
