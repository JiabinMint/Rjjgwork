package com.example.demo.commom;

import com.baomidou.mybatisplus.core.handlers.MetaObjectHandler;
import org.apache.ibatis.reflection.MetaObject;
import org.springframework.stereotype.Component;

import java.util.Date;

@Component
public class LoanTimeFill implements MetaObjectHandler {
    @Override
    public void insertFill(MetaObject record) {
        strictInsertFill(record, "lendTime", Date.class, new Date());
        strictInsertFill(record, "lendtime", Date.class, new Date());
    }

    @Override
    public void updateFill(MetaObject record) {
        // The original lending date is preserved when a loan is edited or renewed.
    }
}
