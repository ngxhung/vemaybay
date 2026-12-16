package com.example.vemaybay.repository;

import com.example.vemaybay.entity.Flight;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDate;
import java.util.List;

public interface FlightRepository extends JpaRepository<Flight, Long> {

    List<Flight> findByDepartureAirportAndArrivalAirport(
            String departureAirport, String arrivalAirport);

    // Khách chỉ thấy chuyến còn ghế Economy và chưa bị admin hủy
    @Query("SELECT f FROM Flight f WHERE f.departureAirport = :from " +
           "AND f.arrivalAirport = :to " +
           "AND CAST(f.departureTime AS date) = :date " +
           "AND f.availableSeatsEconomy > 0 " +
           "AND f.status <> com.example.vemaybay.entity.FlightStatus.CANCELLED")
    List<Flight> searchFlights(
            @Param("from") String from,
            @Param("to") String to,
            @Param("date") LocalDate date);

    List<Flight> findByFlightCode(String flightCode);

    // Tra cứu trạng thái: theo số hiệu + ngày bay (hiện cả chuyến đã hủy / hoãn)
    @Query("SELECT f FROM Flight f WHERE f.flightCode = :code " +
           "AND CAST(f.departureTime AS date) = :date ORDER BY f.departureTime")
    List<Flight> findByCodeAndDate(@Param("code") String code, @Param("date") LocalDate date);

    // Tra cứu trạng thái: theo đường bay + ngày bay
    @Query("SELECT f FROM Flight f WHERE f.departureAirport = :from AND f.arrivalAirport = :to " +
           "AND CAST(f.departureTime AS date) = :date ORDER BY f.departureTime")
    List<Flight> findByRouteAndDate(
            @Param("from") String from, @Param("to") String to, @Param("date") LocalDate date);

    // Lịch bay: các chuyến sắp khởi hành trên một đường bay
    @Query("SELECT f FROM Flight f WHERE f.departureAirport = :from AND f.arrivalAirport = :to " +
           "AND f.departureTime >= :since ORDER BY f.departureTime")
    List<Flight> findUpcomingByRoute(
            @Param("from") String from, @Param("to") String to,
            @Param("since") java.time.LocalDateTime since);
}
