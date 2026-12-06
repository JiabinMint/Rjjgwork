package com.example.demo.commom;

import io.micrometer.core.instrument.Counter;
import io.micrometer.core.instrument.MeterRegistry;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionalEventListener;

@Component
public class LoanMetrics {
    public enum Completed { LEND, RETURN }

    private final Counter lends;
    private final Counter returns;

    public LoanMetrics(MeterRegistry registry) {
        lends = Counter.builder("library.loans").description("Committed circulation operations")
                .tag("operation", "lend").register(registry);
        returns = Counter.builder("library.loans").description("Committed circulation operations")
                .tag("operation", "return").register(registry);
    }

    @TransactionalEventListener
    public void count(Completed event) {
        if (event == Completed.LEND) {
            lends.increment();
        } else {
            returns.increment();
        }
    }
}
