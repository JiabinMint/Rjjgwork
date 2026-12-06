package com.example.demo.controller;

import com.example.demo.commom.Result;
import com.fasterxml.jackson.databind.JsonNode;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.web.client.RestTemplateBuilder;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.util.MultiValueMap;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.client.RestClientException;
import org.springframework.web.client.RestTemplate;

import java.time.Duration;
import java.time.Instant;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.Map;

@RestController
@RequestMapping("/monitoring")
public class MonitoringController {
    private static final int RANGE_MINUTES = 15;
    private static final long STEP_SECONDS = 15;
    private final String queryUrl;
    private final RestTemplate http;

    public MonitoringController(RestTemplateBuilder builder,
                                @Value("${library.prometheus.url:http://127.0.0.1:9096}") String prometheusUrl) {
        queryUrl = prometheusUrl + "/api/v1/query_range";
        http = builder.setConnectTimeout(Duration.ofSeconds(2)).setReadTimeout(Duration.ofSeconds(2)).build();
    }

    @GetMapping
    public Result<?> series() {
        long end = Instant.now().getEpochSecond();
        long roundedEnd = end - end % STEP_SECONDS;
        try {
            Map<String, Object> data = new LinkedHashMap<>();
            data.put("rangeMinutes", RANGE_MINUTES);
            data.put("qps", query("sum(rate(library_api_seconds_count{uri!=\"/api/monitoring\"}[1m])) or vector(0)", roundedEnd));
            data.put("averageMs", query("1000 * sum(rate(library_api_seconds_sum{uri!=\"/api/monitoring\"}[1m])) / sum(rate(library_api_seconds_count{uri!=\"/api/monitoring\"}[1m]))", roundedEnd));
            return Result.success(data);
        } catch (RestClientException e) {
            return Result.error("503", "暂时无法读取 Prometheus 指标，请稍后重试");
        }
    }

    private Object query(String expression, long end) {
        MultiValueMap<String, String> form = new LinkedMultiValueMap<>();
        form.add("query", expression);
        form.add("start", String.valueOf(end - RANGE_MINUTES * 60L));
        form.add("end", String.valueOf(end));
        form.add("step", STEP_SECONDS + "s");
        JsonNode response = http.postForObject(queryUrl, form, JsonNode.class);
        if (response == null || !"success".equals(response.path("status").asText())) {
            throw new RestClientException("Prometheus range query failed");
        }
        JsonNode series = response.path("data").path("result").path(0).path("values");
        return series.isArray() ? series : Collections.emptyList();
    }
}
