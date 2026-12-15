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

    @Query("SELECT f FROM Flight f WHERE f.departureAirport = :from " +
           "AND f.arrivalAirport = :to " +
           "AND CAST(f.departureTime AS date) = :date " +
           "AND f.availableSeatsEconomy > 0")
    List<Flight> searchFlights(
            @Param("from") String from,
            @Param("to") String to,
            @Param("date") LocalDate date);

    List<Flight> findByFlightCode(String flightCode);
}