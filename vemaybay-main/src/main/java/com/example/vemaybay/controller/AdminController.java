package com.example.vemaybay.controller;

import com.example.vemaybay.dto.BookingResponse;
import com.example.vemaybay.service.BookingService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/admin")
@RequiredArgsConstructor
@PreAuthorize("hasRole('ADMIN')") // chặn toàn bộ controller này, chỉ ADMIN mới gọi được
public class AdminController {

    private final BookingService bookingService;

    @GetMapping("/bookings/pending")
    public ResponseEntity<List<BookingResponse>> getPendingBookings() {
        return ResponseEntity.ok(bookingService.getPendingApprovalBookings());
    }

    @PostMapping("/bookings/{bookingCode}/approve")
    public ResponseEntity<BookingResponse> approveBooking(@PathVariable String bookingCode) {
        return ResponseEntity.ok(bookingService.approveBooking(bookingCode));
    }

    @PostMapping("/bookings/{bookingCode}/reject")
    public ResponseEntity<BookingResponse> rejectBooking(@PathVariable String bookingCode) {
        return ResponseEntity.ok(bookingService.rejectBooking(bookingCode));
    }
}