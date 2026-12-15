package com.example.vemaybay.service;

import com.example.vemaybay.dto.FlightResponse;
import com.example.vemaybay.dto.FlightSearchRequest;
import com.example.vemaybay.entity.Flight;
import com.example.vemaybay.repository.FlightRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.util.List;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class FlightService {

    private final FlightRepository flightRepository;

    public List<FlightResponse> searchFlights(FlightSearchRequest request) {
        List<Flight> flights = flightRepository.searchFlights(
                request.getDepartureAirport(),
                request.getArrivalAirport(),
                request.getDepartureDate());

        return flights.stream().map(this::mapToResponse).collect(Collectors.toList());
    }

    public List<FlightResponse> getAllFlights() {
        return flightRepository.findAll().stream()
                .map(this::mapToResponse)
                .collect(Collectors.toList());
    }

    public Flight createFlight(Flight flight) {
        flight.setAvailableSeatsEconomy(flight.getTotalSeatsEconomy());
        flight.setAvailableSeatsBusiness(flight.getTotalSeatsBusiness());
        return flightRepository.save(flight);
    }

    private FlightResponse mapToResponse(Flight f) {
        return FlightResponse.builder()
                .id(f.getId())
                .flightCode(f.getFlightCode())
                .airline(f.getAirline())
                .departureAirport(f.getDepartureAirport())
                .arrivalAirport(f.getArrivalAirport())
                .departureTime(f.getDepartureTime())
                .arrivalTime(f.getArrivalTime())
                .priceEconomy(f.getPriceEconomy())
                .priceBusiness(f.getPriceBusiness())
                .availableSeatsEconomy(f.getAvailableSeatsEconomy())
                .availableSeatsBusiness(f.getAvailableSeatsBusiness())
                .status(f.getStatus().name())
                .build();
    }
}