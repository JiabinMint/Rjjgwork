package com.example.demo.service;

import com.example.demo.mapper.BookMapper;
import com.example.demo.mapper.LendRecordMapper;
import com.example.demo.mapper.UserMapper;
import org.springframework.cache.annotation.Cacheable;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

import java.sql.Timestamp;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@Service
public class DashboardService {
    private static final ZoneId LIBRARY_ZONE = ZoneId.of("Asia/Shanghai");
    private static final int TREND_DAYS = 30;

    private final BookMapper books;
    private final LendRecordMapper loans;
    private final UserMapper users;
    private final JdbcTemplate jdbc;

    public DashboardService(BookMapper books, LendRecordMapper loans, UserMapper users, JdbcTemplate jdbc) {
        this.books = books;
        this.loans = loans;
        this.users = users;
        this.jdbc = jdbc;
    }

    @Cacheable("dashboardStats")
    public Map<String, Object> snapshot() {
        Map<String, Object> stats = new LinkedHashMap<>();
        stats.put("userCount", users.selectCount(null));
        stats.put("lendRecordCount", loans.selectCount(null));

        Map<String, Long> inventory = new LinkedHashMap<>();
        inventory.put("available", 0L);
        inventory.put("borrowed", 0L);
        inventory.put("unclassified", 0L);
        jdbc.query("SELECT status, COUNT(*) AS total FROM book GROUP BY status", rs -> {
            String status = rs.getString("status");
            String bucket = "1".equals(status) ? "available" : "0".equals(status) ? "borrowed" : "unclassified";
            inventory.merge(bucket, rs.getLong("total"), Long::sum);
        });
        stats.put("bookCount", inventory.values().stream().mapToLong(Long::longValue).sum());
        stats.put("inventory", inventory);
        stats.put("lendTrend", lendTrend());
        return stats;
    }

    private List<Map<String, Object>> lendTrend() {
        LocalDate today = LocalDate.now(LIBRARY_ZONE);
        LocalDate first = today.minusDays(TREND_DAYS - 1L);
        Map<LocalDate, Long> counts = new LinkedHashMap<>();
        jdbc.query("SELECT DATE(lend_time) AS lend_day, COUNT(*) AS total FROM lend_record "
                        + "WHERE lend_time >= ? AND lend_time < ? GROUP BY DATE(lend_time)",
                rs -> {
                    counts.put(rs.getDate("lend_day").toLocalDate(), rs.getLong("total"));
                },
                Timestamp.valueOf(first.atStartOfDay()), Timestamp.valueOf(today.plusDays(1).atStartOfDay()));

        List<Map<String, Object>> trend = new ArrayList<>();
        for (LocalDate day = first; !day.isAfter(today); day = day.plusDays(1)) {
            Map<String, Object> point = new LinkedHashMap<>();
            point.put("date", day.toString());
            point.put("count", counts.getOrDefault(day, 0L));
            trend.add(point);
        }
        return trend;
    }
}
