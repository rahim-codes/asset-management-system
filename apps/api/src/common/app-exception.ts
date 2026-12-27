import type { ApiErrorBody, ErrorCode } from '@ams/shared';
import { HttpException, HttpStatus } from '@nestjs/common';

const DEFAULTS: Record<ErrorCode, [status: HttpStatus, message: string]> = {
  VALIDATION_FAILED: [HttpStatus.BAD_REQUEST, 'Some fields are not correct.'],
  UNAUTHENTICATED: [HttpStatus.UNAUTHORIZED, 'Please sign in.'],
  INVALID_CREDENTIALS: [HttpStatus.UNAUTHORIZED, 'Company code, user or password is wrong.'],
  ACCOUNT_LOCKED: [HttpStatus.UNAUTHORIZED, 'Too many wrong attempts. Try again later.'],
  INVALID_TWO_FACTOR_CODE: [HttpStatus.UNAUTHORIZED, 'The code is wrong or already used.'],
  CHALLENGE_EXPIRED: [HttpStatus.UNAUTHORIZED, 'This took too long. Sign in again.'],
  FORBIDDEN: [HttpStatus.FORBIDDEN, 'You do not have permission for this.'],
  PASSWORD_CHANGE_REQUIRED: [HttpStatus.FORBIDDEN, 'Choose a new password first.'],
  WRONG_PASSWORD: [HttpStatus.BAD_REQUEST, 'The current password is wrong.'],
  LAST_SUPER_ADMIN: [HttpStatus.CONFLICT, 'A company needs at least one active Super Admin.'],
  ROLE_IN_USE: [HttpStatus.CONFLICT, 'Users still have this role.'],
  CSRF_REJECTED: [HttpStatus.FORBIDDEN, 'The request did not come from the application.'],
  FILE_NOT_ALLOWED: [HttpStatus.BAD_REQUEST, 'The file is too big or of a wrong type.'],
  WRONG_EXCEL_FILE: [HttpStatus.BAD_REQUEST, 'This is not the Excel file made for this import.'],
  NOT_POSSIBLE_NOW: [HttpStatus.CONFLICT, 'You can not do this now. The ticket may have changed.'],
  NOT_ENOUGH_STOCK: [HttpStatus.CONFLICT, 'There is not enough of this part in the store.'],
  ASSET_IS_OUTSIDE: [HttpStatus.CONFLICT, 'This asset is outside already.'],
  COST_NEEDS_APPROVAL: [HttpStatus.CONFLICT, 'The cost is over the limit.'],
  SERIAL_NUMBER_EXISTS: [HttpStatus.CONFLICT, 'Another asset has this serial number.'],
  ASSET_IS_SCRAPPED: [HttpStatus.CONFLICT, 'A scrapped asset can not have a new ticket.'],
  ASSET_HAS_OPEN_TICKET: [HttpStatus.CONFLICT, 'This asset has an open ticket.'],
  ASSET_NEEDS_TRANSFER: [HttpStatus.CONFLICT, 'Another department or user needs a transfer.'],
  ASSET_IS_LENT: [HttpStatus.CONFLICT, 'This asset is given out as standby.'],
  ASSET_HAS_REQUEST: [HttpStatus.CONFLICT, 'A transfer or scrap of this asset is not finished.'],
  LICENSE_IS_FULL: [HttpStatus.CONFLICT, 'Every copy of this license is in use.'],
  EMPLOYEE_HAS_ASSETS: [HttpStatus.CONFLICT, 'This employee still has assets.'],
  OWN_REQUEST: [HttpStatus.FORBIDDEN, 'Somebody else must decide about your request.'],
  NOT_FOUND: [HttpStatus.NOT_FOUND, 'Not found.'],
  CONFLICT: [HttpStatus.CONFLICT, 'This already exists.'],
  TOO_MANY_REQUESTS: [HttpStatus.TOO_MANY_REQUESTS, 'Too many requests. Wait a minute.'],
  INTERNAL_ERROR: [HttpStatus.INTERNAL_SERVER_ERROR, 'Something went wrong on the server.'],
};

/** The only exception business code should throw. */
export class AppException extends HttpException {
  constructor(code: ErrorCode, fields?: ApiErrorBody['fields']) {
    const [status, message] = DEFAULTS[code];
    super({ code, message, ...(fields && { fields }) } satisfies ApiErrorBody, status);
  }
}
