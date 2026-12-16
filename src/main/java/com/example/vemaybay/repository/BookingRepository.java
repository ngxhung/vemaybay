package com.example.vemaybay.repository;

import com.example.vemaybay.entity.Booking;
import com.example.vemaybay.entity.BookingStatus;
import org.springframework.data.jpa.repository.JpaRepository;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

public interface BookingRepository extends JpaRepository<Booking, Long> {
    Optional<Booking> findByBookingCode(String bookingCode);
    List<Booking> findByUserId(Long userId);
    List<Booking> findByStatus(BookingStatus status);
    List<Booking> findByStatusAndExpiresAtBefore(BookingStatus status, LocalDateTime time);

    List<Booking> findAllByOrderByCreatedAtDesc();
    List<Booking> findByStatusOrderByCreatedAtDesc(BookingStatus status);
    boolean existsByFlightId(Long flightId);
    List<Booking> findByFlightId(Long flightId);
    long countByUserId(Long userId);
}
