package com.example.demo.controller;

import com.example.demo.commom.LibraryConfig;
import com.example.demo.commom.Result;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import javax.annotation.Resource;
import java.util.LinkedHashMap;
import java.util.Map;

/**
 * 对外暴露的业务配置（只读，且只放白名单字段）
 *
 * <p>前端借书时要算应还日期、要提示"最多借几本"，这些值来自 Nacos，
 * 前端不能写死 30 天，所以开一个只读接口给它。
 * 不放数据库密码这类敏感项，白名单写死在这里。
 */
@RestController
@RequestMapping("/config")
public class ConfigController {

    @Resource
    private LibraryConfig libraryConfig;

    @GetMapping("/public")
    public Result<?> publicConfig() {
        Map<String, Object> config = new LinkedHashMap<>();
        config.put("lendDays", libraryConfig.getLendDays());
        config.put("maxPerUser", libraryConfig.getMaxPerUser());
        return Result.success(config);
    }
}
