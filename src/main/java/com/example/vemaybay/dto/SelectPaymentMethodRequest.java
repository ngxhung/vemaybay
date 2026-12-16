package com.example.vemaybay.dto;

import lombok.Data;

@Data
public class SelectPaymentMethodRequest {
    private String paymentMethod; // "CASH" hoặc "BANK_TRANSFER"
}