import { IsEmail, IsNotEmpty, IsString, MinLength } from 'class-validator';
import { LoginRequestDto } from '@secure/data';

/**
 * Validated request body for POST /auth/login.
 *
 * Implements the LoginRequestDto interface from @secure/data so the compiler
 * enforces structural compatibility, while class-validator decorators let the
 * global ValidationPipe reject malformed payloads with 400 before any auth
 * logic runs.
 *
 * Why a class and not just the interface?
 *   TypeScript interfaces are erased at runtime. class-validator needs a real
 *   class with decorator metadata to build validation rules. The interface in
 *   @secure/data stays as the shared contract; this class is the API-layer
 *   enforcement mechanism.
 */
export class LoginDto implements LoginRequestDto {
  @IsEmail({}, { message: 'email must be a valid email address' })
  @IsNotEmpty({ message: 'email is required' })
  email!: string;

  @IsString()
  @IsNotEmpty({ message: 'password is required' })
  @MinLength(8, { message: 'password must be at least 8 characters' })
  password!: string;
}
