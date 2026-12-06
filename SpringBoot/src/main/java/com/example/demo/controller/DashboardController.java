package com.example.demo.controller;

import com.example.demo.LoginUser;
import com.example.demo.commom.Result;
import com.example.demo.service.DashboardService;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.LinkedHashMap;
import java.util.Map;

@RestController
@RequestMapping("/dashboard")
public class DashboardController {
    private final DashboardService dashboard;

    public DashboardController(DashboardService dashboard) {
        this.dashboard = dashboard;
    }

    @GetMapping
    public Result<?> dashboardrecords() {
        Map<String, Object> stats = new LinkedHashMap<>(dashboard.snapshot());
        stats.put("visitCount", LoginUser.getVisitCount());
        return Result.success(stats);
    }
}
