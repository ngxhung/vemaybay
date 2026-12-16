package com.example.vemaybay.dto;

import lombok.Data;
import java.time.LocalDate;

@Data
public class FlightSearchRequest {
    private String departureAirport;
    private String arrivalAirport;
    private LocalDate departureDate;
}