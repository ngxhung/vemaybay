package com.example.vemaybay.config;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

import java.util.Map;

/**
 * Gom xử lý lỗi về một chỗ: trả JSON {"message": "..."} với đúng mã HTTP
 * thay vì để Spring trả 500 cho mọi lỗi nghiệp vụ.
 */
@RestControllerAdvice
public class GlobalExceptionHandler {

    // Dữ liệu không hợp lệ / không tìm thấy (vd: "Không tìm thấy booking", "Email đã được đăng ký")
    @ExceptionHandler(IllegalArgumentException.class)
    public ResponseEntity<Map<String, String>> handleBadRequest(IllegalArgumentException e) {
        return build(HttpStatus.BAD_REQUEST, e.getMessage());
    }

    // Sai trạng thái nghiệp vụ (vd: hết ghế, booking không ở trạng thái chờ duyệt)
    @ExceptionHandler(IllegalStateException.class)
    public ResponseEntity<Map<String, String>> handleConflict(IllegalStateException e) {
        return build(HttpStatus.CONFLICT, e.getMessage());
    }

    // Không có quyền (vd: xem/hủy booking của người khác, user thường gọi API admin)
    @ExceptionHandler(AccessDeniedException.class)
    public ResponseEntity<Map<String, String>> handleForbidden(AccessDeniedException e) {
        return build(HttpStatus.FORBIDDEN, e.getMessage());
    }

    // Sai email hoặc mật khẩu khi đăng nhập
    @ExceptionHandler(BadCredentialsException.class)
    public ResponseEntity<Map<String, String>> handleBadCredentials(BadCredentialsException e) {
        return build(HttpStatus.UNAUTHORIZED, "Sai email hoặc mật khẩu");
    }

    // Dữ liệu gửi lên không qua @Valid (vd: thiếu giá vé, mã chuyến bay quá dài)
    @ExceptionHandler(MethodArgumentNotValidException.class)
    public ResponseEntity<Map<String, String>> handleValidation(MethodArgumentNotValidException e) {
        String message = e.getBindingResult().getFieldErrors().stream()
                .map(f -> f.getDefaultMessage())
                .findFirst()
                .orElse("Dữ liệu không hợp lệ");
        return build(HttpStatus.BAD_REQUEST, message);
    }

    private ResponseEntity<Map<String, String>> build(HttpStatus status, String message) {
        return ResponseEntity.status(status).body(Map.of("message", message == null ? "Lỗi không xác định" : message));
    }
}
