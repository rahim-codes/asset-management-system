import type { ErrorCode } from '@ams/shared';
import {
  Catch,
  HttpException,
  Logger,
  type ArgumentsHost,
  type ExceptionFilter,
} from '@nestjs/common';
import type { Response } from 'express';
import { Prisma } from '../generated/prisma/client.js';
import { AppException } from './app-exception.js';

const CODE_BY_STATUS: Record<number, ErrorCode> = {
  400: 'VALIDATION_FAILED',
  401: 'UNAUTHENTICATED',
  403: 'FORBIDDEN',
  404: 'NOT_FOUND',
  409: 'CONFLICT',
  413: 'FILE_NOT_ALLOWED',
  429: 'TOO_MANY_REQUESTS',
};

const CODE_BY_PRISMA_ERROR: Record<string, ErrorCode> = {
  P2002: 'CONFLICT', // unique constraint
  P2003: 'CONFLICT', // still used by another record, or points to a missing one
  P2025: 'NOT_FOUND',
};

/** Gives every error the same body and keeps internal details out of it. */
@Catch()
export class ExceptionToResponseFilter implements ExceptionFilter {
  private readonly logger = new Logger('Exception');

  catch(error: unknown, host: ArgumentsHost) {
    const exception = this.toAppException(error);
    host
      .switchToHttp()
      .getResponse<Response>()
      .status(exception.getStatus())
      .json(exception.getResponse());
  }

  private toAppException(error: unknown): AppException {
    if (error instanceof AppException) return error;

    const code =
      error instanceof HttpException
        ? CODE_BY_STATUS[error.getStatus()]
        : error instanceof Prisma.PrismaClientKnownRequestError
          ? CODE_BY_PRISMA_ERROR[error.code]
          : undefined;
    if (code) return new AppException(code);

    this.logger.error(error instanceof Error ? error.stack : error);
    return new AppException('INTERNAL_ERROR');
  }
}
