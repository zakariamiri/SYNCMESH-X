package org.sid.project_service.exception;
public class ProjectException extends RuntimeException {
 private final int status;
 public ProjectException(int status,String message){super(message);this.status=status;}
 public int status(){return status;}
}
