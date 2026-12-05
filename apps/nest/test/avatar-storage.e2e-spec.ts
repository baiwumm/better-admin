import { BadRequestException, PayloadTooLargeException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { AvatarStorageService } from '@/account/avatar-storage.service';

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0]);
const WEBP = Buffer.concat([
  Buffer.from('RIFF', 'ascii'),
  Buffer.from([0x04, 0x00, 0x00, 0x00]),
  Buffer.from('WEBP', 'ascii'),
]);

function expectInvalid(
  service: AvatarStorageService,
  file: { mimetype: string; size: number; buffer?: Buffer },
  code: string,
): void {
  try {
    service.assertValidFile(file);
  } catch (error) {
    const expectedException =
      code === 'AVATAR_FILE_TOO_LARGE' ? PayloadTooLargeException : BadRequestException;
    expect(error).toBeInstanceOf(expectedException);
    expect((error as BadRequestException | PayloadTooLargeException).getResponse()).toMatchObject({ code });
    return;
  }

  throw new Error('预期文件校验失败');
}

describe('AvatarStorageService file validation', () => {
  const service = new AvatarStorageService();

  it('接受 PNG / JPEG / WebP 的正确魔数', () => {
    expect(service.assertValidFile({ mimetype: 'image/png', size: PNG.length, buffer: PNG }))
      .toEqual({ ext: 'png' });
    expect(service.assertValidFile({ mimetype: 'image/jpeg', size: JPEG.length, buffer: JPEG }))
      .toEqual({ ext: 'jpg' });
    expect(service.assertValidFile({ mimetype: 'image/webp', size: WEBP.length, buffer: WEBP }))
      .toEqual({ ext: 'webp' });
  });

  it('拒绝伪装为图片的文本与签名错配', () => {
    expectInvalid(
      service,
      { mimetype: 'image/png', size: 5, buffer: Buffer.from('<html>') },
      'AVATAR_FILE_INVALID',
    );
    expectInvalid(
      service,
      { mimetype: 'image/jpeg', size: PNG.length, buffer: PNG },
      'AVATAR_FILE_INVALID',
    );
  });

  it('拒绝截断的魔数', () => {
    expectInvalid(
      service,
      { mimetype: 'image/png', size: 4, buffer: PNG.subarray(0, 4) },
      'AVATAR_FILE_INVALID',
    );
    expectInvalid(
      service,
      { mimetype: 'image/webp', size: 8, buffer: WEBP.subarray(0, 8) },
      'AVATAR_FILE_INVALID',
    );
  });

  it('超大文件返回 413 AVATAR_FILE_TOO_LARGE', () => {
    expectInvalid(
      service,
      { mimetype: 'image/png', size: 2 * 1024 * 1024 + 1 },
      'AVATAR_FILE_TOO_LARGE',
    );
  });

  it('从公开 URL 解析 Storage 对象路径', () => {
    expect(
      service.objectPathFromUrl(
        'https://example.supabase.co/storage/v1/object/public/avatars/user-1.png?v=123',
      ),
    ).toBe('user-1.png');
    expect(service.objectPathFromUrl(null)).toBeNull();
    expect(service.objectPathFromUrl('not-a-storage-url')).toBeNull();
  });

  it('伪装文件在上传前被拒，不会初始化 Storage 客户端', async () => {
    const originalUrl = process.env.SUPABASE_URL;
    const originalKey = process.env.SUPABASE_SECRET_KEY;
    delete process.env.SUPABASE_URL;
    delete process.env.SUPABASE_SECRET_KEY;

    try {
      await expect(
        service.upload('user-1', {
          buffer: Buffer.from('<html>not an image</html>'),
          mimetype: 'image/png',
          size: 24,
        }),
      ).rejects.toBeInstanceOf(BadRequestException);
    } finally {
      if (originalUrl === undefined) delete process.env.SUPABASE_URL;
      else process.env.SUPABASE_URL = originalUrl;
      if (originalKey === undefined) delete process.env.SUPABASE_SECRET_KEY;
      else process.env.SUPABASE_SECRET_KEY = originalKey;
    }
  });
});
