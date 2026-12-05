import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  PayloadTooLargeException,
} from '@nestjs/common';
import { Response } from 'express';

/** multer 在业务校验前拦截超限文件，统一映射为契约中的头像超限错误。 */
@Catch(PayloadTooLargeException)
export class AvatarUploadExceptionFilter implements ExceptionFilter {
  catch(exception: PayloadTooLargeException, host: ArgumentsHost): void {
    const response = host.switchToHttp().getResponse<Response>();
    const body = exception.getResponse();
    const payload =
      typeof body === 'object' && body !== null && 'code' in body
        ? body
        : { code: 'AVATAR_FILE_TOO_LARGE', message: '头像文件不能超过 2MB' };

    response.status(413).json(payload);
  }
}
