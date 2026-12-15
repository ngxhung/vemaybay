package com.example.vemaybay.dto;

import lombok.Data;

import java.util.List;

@Data
public class BookingRequest {
    private Long flightId;
    private List<PassengerRequest> passengers;

    @Data
    public static class PassengerRequest {
        private String fullName;
        private String idNumber;
        private String dateOfBirth;
        private String seatClass; // "ECONOMY" hoặc "BUSINESS"
    }
}