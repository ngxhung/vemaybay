package com.example.vemaybay.service;

import com.example.vemaybay.dto.BookingRequest;
import com.example.vemaybay.dto.BookingResponse;
import com.example.vemaybay.entity.*;
import com.example.vemaybay.repository.BookingRepository;
import com.example.vemaybay.repository.FlightRepository;
import jakarta.persistence.OptimisticLockException;
import lombok.RequiredArgsConstructor;
import org.springframework.dao.OptimisticLockingFailureException;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class BookingService {

    private final BookingRepository bookingRepository;
    private final FlightRepository flightRepository;

    @Transactional
    public BookingResponse createBooking(Long userId, BookingRequest request) {
        Flight flight = flightRepository.findById(request.getFlightId())
                .orElseThrow(() -> new IllegalArgumentException("Không tìm thấy chuyến bay"));

        if (request.getPassengers() == null || request.getPassengers().isEmpty()) {
            throw new IllegalArgumentException("Cần ít nhất 1 hành khách");
        }

        int economyCount = 0;
        int businessCount = 0;

        List<Passenger> passengers = new ArrayList<>();
        int n = 0;
        for (BookingRequest.PassengerRequest p : request.getPassengers()) {
            n++;
            if (p.getFullName() == null || p.getFullName().isBlank()) {
                throw new IllegalArgumentException("Hành khách " + n + ": thiếu họ tên");
            }
            if (p.getIdNumber() == null || !p.getIdNumber().matches("\\d{12}")) {
                throw new IllegalArgumentException("Hành khách " + n + ": CCCD phải gồm đúng 12 chữ số");
            }
            if (p.getDateOfBirth() == null || p.getDateOfBirth().isBlank()) {
                throw new IllegalArgumentException("Hành khách " + n + ": thiếu ngày sinh");
            }
            try {
                if (LocalDate.parse(p.getDateOfBirth()).isAfter(LocalDate.now())) {
                    throw new IllegalArgumentException("Hành khách " + n + ": ngày sinh không hợp lệ");
                }
            } catch (DateTimeParseException e) {
                throw new IllegalArgumentException("Hành khách " + n + ": ngày sinh không đúng định dạng");
            }
            if (p.getSeatClass() == null) {
                throw new IllegalArgumentException("Hành khách " + n + ": thiếu hạng ghế");
            }

            SeatClass seatClass = SeatClass.valueOf(p.getSeatClass());
            if (seatClass == SeatClass.ECONOMY) economyCount++;
            else businessCount++;

            passengers.add(Passenger.builder()
                    .fullName(p.getFullName().trim())
                    .idNumber(p.getIdNumber())
                    .dateOfBirth(p.getDateOfBirth())
                    .seatClass(seatClass)
                    .build());
        }

        if (flight.getAvailableSeatsEconomy() < economyCount) {
            throw new IllegalStateException("Không đủ ghế Economy, còn lại: " + flight.getAvailableSeatsEconomy());
        }
        if (flight.getAvailableSeatsBusiness() < businessCount) {
            throw new IllegalStateException("Không đủ ghế Business, còn lại: " + flight.getAvailableSeatsBusiness());
        }

        flight.setAvailableSeatsEconomy(flight.getAvailableSeatsEconomy() - economyCount);
        flight.setAvailableSeatsBusiness(flight.getAvailableSeatsBusiness() - businessCount);

        try {
            flightRepository.saveAndFlush(flight);
        } catch (OptimisticLockingFailureException | OptimisticLockException e) {
            throw new IllegalStateException("Ghế vừa bị người khác đặt mất, thử lại nhé");
        }

        double totalPrice = economyCount * flight.getPriceEconomy()
                + businessCount * (flight.getPriceBusiness() != null ? flight.getPriceBusiness() : 0);

        Booking booking = Booking.builder()
                .bookingCode(generateBookingCode())
                .user(User.builder().id(userId).build())
                .flight(flight)
                .totalPrice(totalPrice)
                .status(BookingStatus.PENDING)
                .build();

        passengers.forEach(p -> p.setBooking(booking));
        booking.setPassengers(passengers);

        Booking saved = bookingRepository.save(booking);
        return mapToResponse(saved);
    }

    @Transactional(readOnly = true)
    public BookingResponse getBookingByCode(String bookingCode, User currentUser) {
        Booking booking = bookingRepository.findByBookingCode(bookingCode)
                .orElseThrow(() -> new IllegalArgumentException("Không tìm thấy booking"));
        checkOwnerOrAdmin(booking, currentUser);
        return mapToResponse(booking);
    }

    @Transactional(readOnly = true)
    public List<BookingResponse> getMyBookings(Long userId) {
        return bookingRepository.findByUserId(userId).stream()
                .map(this::mapToResponse)
                .collect(Collectors.toList());
    }

    @Transactional
    public void cancelBooking(String bookingCode, User currentUser) {
        Booking booking = bookingRepository.findByBookingCode(bookingCode)
                .orElseThrow(() -> new IllegalArgumentException("Không tìm thấy booking"));

        checkOwnerOrAdmin(booking, currentUser);

        if (booking.getStatus() == BookingStatus.CANCELLED) {
            return;
        }

        Flight flight = booking.getFlight();
        long economyCount = booking.getPassengers().stream()
                .filter(p -> p.getSeatClass() == SeatClass.ECONOMY).count();
        long businessCount = booking.getPassengers().stream()
                .filter(p -> p.getSeatClass() == SeatClass.BUSINESS).count();

        flight.setAvailableSeatsEconomy((int) (flight.getAvailableSeatsEconomy() + economyCount));
        flight.setAvailableSeatsBusiness((int) (flight.getAvailableSeatsBusiness() + businessCount));
        flightRepository.save(flight);

        booking.setStatus(BookingStatus.CANCELLED);
        bookingRepository.save(booking);
    }

    @Transactional
    public BookingResponse selectPaymentMethod(String bookingCode, Long userId, String paymentMethodStr) {
        Booking booking = bookingRepository.findByBookingCode(bookingCode)
                .orElseThrow(() -> new IllegalArgumentException("Không tìm thấy booking"));

        if (!booking.getUser().getId().equals(userId)) {
            throw new IllegalStateException("Booking này không thuộc về bạn");
        }

        if (booking.getStatus() != BookingStatus.PENDING) {
            throw new IllegalStateException("Booking không ở trạng thái chờ chọn thanh toán");
        }

        PaymentMethod method = PaymentMethod.valueOf(paymentMethodStr);
        booking.setPaymentMethod(method);

        if (method == PaymentMethod.CASH) {
            booking.setStatus(BookingStatus.AWAITING_CONFIRMATION);
        }

        Booking saved = bookingRepository.save(booking);
        return mapToResponse(saved);
    }

    @Transactional
    public BookingResponse markAsPaid(String bookingCode, Long userId) {
        Booking booking = bookingRepository.findByBookingCode(bookingCode)
                .orElseThrow(() -> new IllegalArgumentException("Không tìm thấy booking"));

        if (!booking.getUser().getId().equals(userId)) {
            throw new IllegalStateException("Booking này không thuộc về bạn");
        }

        if (booking.getPaymentMethod() != PaymentMethod.BANK_TRANSFER) {
            throw new IllegalStateException("Chỉ áp dụng cho thanh toán chuyển khoản");
        }

        if (booking.getStatus() != BookingStatus.PENDING) {
            throw new IllegalStateException("Booking không ở trạng thái chờ thanh toán");
        }

        booking.setStatus(BookingStatus.AWAITING_CONFIRMATION);
        Booking saved = bookingRepository.save(booking);
        return mapToResponse(saved);
    }

    @Transactional(readOnly = true)
    public List<BookingResponse> getPendingApprovalBookings() {
        return bookingRepository.findByStatus(BookingStatus.AWAITING_CONFIRMATION).stream()
                .map(this::mapToResponse)
                .collect(Collectors.toList());
    }

    @Transactional
    public BookingResponse approveBooking(String bookingCode) {
        Booking booking = bookingRepository.findByBookingCode(bookingCode)
                .orElseThrow(() -> new IllegalArgumentException("Không tìm thấy booking"));

        if (booking.getStatus() != BookingStatus.AWAITING_CONFIRMATION) {
            throw new IllegalStateException("Booking không ở trạng thái chờ duyệt");
        }

        booking.setStatus(BookingStatus.CONFIRMED);
        Booking saved = bookingRepository.save(booking);
        return mapToResponse(saved);
    }

    @Transactional
    public BookingResponse rejectBooking(String bookingCode) {
        Booking booking = bookingRepository.findByBookingCode(bookingCode)
                .orElseThrow(() -> new IllegalArgumentException("Không tìm thấy booking"));

        if (booking.getStatus() != BookingStatus.AWAITING_CONFIRMATION) {
            throw new IllegalStateException("Booking không ở trạng thái chờ duyệt");
        }

        Flight flight = booking.getFlight();
        long economyCount = booking.getPassengers().stream()
                .filter(p -> p.getSeatClass() == SeatClass.ECONOMY).count();
        long businessCount = booking.getPassengers().stream()
                .filter(p -> p.getSeatClass() == SeatClass.BUSINESS).count();

        flight.setAvailableSeatsEconomy((int) (flight.getAvailableSeatsEconomy() + economyCount));
        flight.setAvailableSeatsBusiness((int) (flight.getAvailableSeatsBusiness() + businessCount));
        flightRepository.save(flight);

        booking.setStatus(BookingStatus.CANCELLED);
        Booking saved = bookingRepository.save(booking);
        return mapToResponse(saved);
    }

    // Chỉ chủ booking hoặc ADMIN mới được xem / hủy booking
    private void checkOwnerOrAdmin(Booking booking, User currentUser) {
        boolean isOwner = booking.getUser().getId().equals(currentUser.getId());
        boolean isAdmin = currentUser.getRole() == Role.ADMIN;
        if (!isOwner && !isAdmin) {
            throw new AccessDeniedException("Booking này không thuộc về bạn");
        }
    }

    private String generateBookingCode() {
        return "BK" + UUID.randomUUID().toString().substring(0, 10).toUpperCase().replace("-", "");
    }

    private BookingResponse mapToResponse(Booking b) {
        return BookingResponse.builder()
                .id(b.getId())
                .bookingCode(b.getBookingCode())
                .flightCode(b.getFlight().getFlightCode())
                .departureAirport(b.getFlight().getDepartureAirport())
                .arrivalAirport(b.getFlight().getArrivalAirport())
                .totalPrice(b.getTotalPrice())
                .status(b.getStatus().name())
                .paymentMethod(b.getPaymentMethod() != null ? b.getPaymentMethod().name() : null)
                .expiresAt(b.getExpiresAt())
                .passengers(b.getPassengers().stream()
                        .map(p -> BookingResponse.PassengerInfo.builder()
                                .fullName(p.getFullName())
                                .seatClass(p.getSeatClass().name())
                                .seatNumber(p.getSeatNumber())
                                .build())
                        .collect(Collectors.toList()))
                .build();
    }
}
