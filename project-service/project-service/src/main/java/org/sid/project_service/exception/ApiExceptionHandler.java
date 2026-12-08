package org.sid.project_service.exception;
import jakarta.validation.ConstraintViolationException;
import org.slf4j.*;
import org.springframework.dao.*;
import org.springframework.http.ProblemDetail;
import org.springframework.http.HttpStatusCode;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.method.annotation.HandlerMethodValidationException;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;
@RestControllerAdvice
public class ApiExceptionHandler {
 private static final Logger log=LoggerFactory.getLogger(ApiExceptionHandler.class);
 @ExceptionHandler(ProjectException.class) ProblemDetail business(ProjectException error){return ProblemDetail.forStatusAndDetail(HttpStatusCode.valueOf(error.status()),error.getMessage());}
 @ExceptionHandler({MethodArgumentNotValidException.class,ConstraintViolationException.class,HandlerMethodValidationException.class,HttpMessageNotReadableException.class,MethodArgumentTypeMismatchException.class})
 ProblemDetail invalid(Exception error){return ProblemDetail.forStatusAndDetail(HttpStatusCode.valueOf(400),"Vérifiez les champs et les paramètres de recherche.");}
 @ExceptionHandler({OptimisticLockingFailureException.class,DataIntegrityViolationException.class}) ProblemDetail conflict(){return ProblemDetail.forStatusAndDetail(HttpStatusCode.valueOf(409),"Ce projet vient d’être modifié. Actualisez ses informations.");}
 @ExceptionHandler(DataAccessException.class) ProblemDetail database(DataAccessException error){log.error("Project database unavailable ({})",error.getClass().getSimpleName());return ProblemDetail.forStatusAndDetail(HttpStatusCode.valueOf(503),"Les projets sont momentanément indisponibles. Réessayez.");}
 @ExceptionHandler(Exception.class) ProblemDetail unexpected(Exception error){log.error("Unexpected project failure",error);return ProblemDetail.forStatusAndDetail(HttpStatusCode.valueOf(500),"Une erreur temporaire empêche cette action. Réessayez.");}
}
