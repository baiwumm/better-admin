/**
 * Account 契约用例（6 操作）：profile 读写、email、password 策略、头像四态。
 */
import { describe, expect, it } from 'vitest';
import { ADMIN_PASSWORD, ADMIN_USER, TARGETS } from './helpers/env';
import { expectEnvelope, expectError, request } from './helpers/http';
import { expectSchema } from './helpers/contract-schema';
import { fixture, VIEWER_PASSWORD } from './helpers/fixtures';
import { hit } from './helpers/coverage';

function pngBlob(): Blob {
  // 最小 PNG 头（8 字节签名）+ 尾部填充，魔数校验可过；黑盒不关心图像内容
  const bytes = new Uint8Array(64);
  bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 0);
  return new Blob([bytes], { type: 'image/png' });
}

describe.each(TARGETS)('[$name] Account（主实例）', ({ name, main }) => {
  const target = { name, main, guard: '' };

  it('S1 accountGetProfile 结构', async () => {
    const fx = await fixture(target);
    const res = await request(main, 'GET', '/account/profile', { token: fx.adminToken });
    hit(target, 'accountGetProfile');
    const env = expectEnvelope(res);
    expectSchema('AccountProfile', env.data);
    expect(env.data.username).toBe(ADMIN_USER);
  });

  it('S1 accountUpdateProfile 改 displayName；S3 phone 非法格式 400', async () => {
    const fx = await fixture(target);
    const before = await request<{ data: { displayName: string; phone: string | null; tags: string[] } }>(
      main,
      'GET',
      '/account/profile',
      { token: fx.adminToken },
    );
    const original = expectEnvelope(before).data;

    const updated = await request<{ data: { displayName: string } }>(main, 'PUT', '/account/profile', {
      token: fx.adminToken,
      body: { displayName: `${original.displayName}·契约`, tags: original.tags },
    });
    hit(target, 'accountUpdateProfile');
    const env = expectEnvelope(updated);
    expectSchema('AccountProfile', env.data);
    expect(env.data.displayName.endsWith('·契约')).toBe(true);

    // 还原
    const restore = await request(main, 'PUT', '/account/profile', {
      token: fx.adminToken,
      body: { displayName: original.displayName },
    });
    expectEnvelope(restore);

    const badPhone = await request(main, 'PUT', '/account/profile', {
      token: fx.adminToken,
      body: { phone: '12345' },
    });
    expectError(badPhone, 400, 'VALIDATION_ERROR');
  });

  it('S1 accountUpdateEmail 成功链路；S2 EMAIL_EXISTS 409；S3 CURRENT_PASSWORD_INCORRECT 400', async () => {
    const fx = await fixture(target);
    const before = await request<{ data: { email: string } }>(main, 'GET', '/account/profile', { token: fx.adminToken });
    const originalEmail = expectEnvelope(before).data.email;

    // 409：与既有用户邮箱冲突（用受限用户邮箱）
    const conflict = await request(main, 'PUT', '/account/email', {
      token: fx.adminToken,
      body: { email: `${fx.viewerUsername}@contract.test`, currentPassword: ADMIN_PASSWORD },
    });
    hit(target, 'accountUpdateEmail');
    expectError(conflict, 409, 'EMAIL_EXISTS');

    // 400：当前密码错误
    const wrongPw = await request(main, 'PUT', '/account/email', {
      token: fx.adminToken,
      body: { email: originalEmail, currentPassword: 'WrongPass1A' },
    });
    expectError(wrongPw, 400, 'CURRENT_PASSWORD_INCORRECT');

    // 成功改后还原
    const stamp = Date.now().toString(36);
    const change = await request(main, 'PUT', '/account/email', {
      token: fx.adminToken,
      body: { email: `contract-${stamp}@contract.test`, currentPassword: ADMIN_PASSWORD },
    });
    expectEnvelope(change);
    const restore = await request(main, 'PUT', '/account/email', {
      token: fx.adminToken,
      body: { email: originalEmail, currentPassword: ADMIN_PASSWORD },
    });
    expectEnvelope(restore);
  });

  it('accountUpdatePassword 策略（全部为拒绝路径，绝不真改密）', async () => {
    const fx = await fixture(target);
    // ⚠️ 本用例所有请求都必须被拒（400）：admin 密码一旦被改会触发 tokenVersion+1，
    // 后续文件的夹具登录全部 401（第一轮 CI 曾因此连锁失败）。「与当前密码相同」
    // 这条规则对 admin 不可达——admin123 必先命中「密码包含用户名」，故改用
    // 受限用户（用户名 ctr_viewer_*，密码 Viewer123 不含用户名）验证。
    const cases: Array<{ body: { currentPassword: string; newPassword: string }; status: number; code?: string }> = [
      { body: { currentPassword: ADMIN_PASSWORD, newPassword: `xx${ADMIN_PASSWORD}yy` }, status: 400, code: 'PASSWORD_CONTAINS_USERNAME' },
      { body: { currentPassword: ADMIN_PASSWORD, newPassword: 'short' }, status: 400, code: 'VALIDATION_ERROR' },
      { body: { currentPassword: 'WrongPass1A', newPassword: 'GoodPass1A' }, status: 400, code: 'CURRENT_PASSWORD_INCORRECT' },
    ];
    for (const c of cases) {
      const res = await request(main, 'PUT', '/account/password', { token: fx.adminToken, body: c.body });
      hit(target, 'accountUpdatePassword');
      expectError(res, c.status, c.code);
    }

    // 同旧密码规则：受限用户 Viewer123（不含用户名），新密码 = 当前密码 → 400
    const sameAsOld = await request(main, 'PUT', '/account/password', {
      token: fx.viewerToken,
      body: { currentPassword: VIEWER_PASSWORD, newPassword: VIEWER_PASSWORD },
    });
    expectError(sameAsOld, 400, 'PASSWORD_SAME_AS_OLD');

    // 安全兜底：admin 口令必须仍然可用（防止上面的用例意外改密）
    const stillWorks = await request(main, 'POST', '/auth/login', {
      body: { username: ADMIN_USER, password: ADMIN_PASSWORD },
    });
    expectEnvelope(stillWorks);
  });

  it('S1 accountUploadAvatar 200（A0 对账 #5 收敛态）+ S2 缺文件 + S4 超限 + accountDeleteAvatar 200', async () => {
    const fx = await fixture(target);

    // S2 缺文件：Nest 走 multer 400 AVATAR_FILE_INVALID；Next / Nuxt 的
    // readFormData 对无 Content-Type 空请求抛框架 TypeError → 500 INTERNAL_ERROR
    // （契约未约束无类型空 POST，按实现差异放行两态）
    const missing = await request(main, 'POST', '/account/avatar', { token: fx.adminToken });
    hit(target, 'accountUploadAvatar');
    if (name === 'nest') {
      expectError(missing, 400, 'AVATAR_FILE_INVALID');
    } else {
      expect([400, 500]).toContain(missing.status);
    }

    // S1 上传成功：CI 无 Supabase 密钥，实现按契约抛 500 AVATAR_UPLOAD_FAILED
    // （Storage 写入失败路径，契约已声明）；本地有密钥环境才是 200
    const form = new FormData();
    form.append('file', pngBlob(), 'contract.png');
    const upload = await request<{ data?: { avatar: string }; code?: string }>(main, 'POST', '/account/avatar', {
      token: fx.adminToken,
      body: form,
    });
    const hasSupabase = !!process.env.SUPABASE_URL && !!process.env.SUPABASE_SECRET_KEY;
    if (!hasSupabase) {
      expectError(upload, 500);
      expect(['AVATAR_UPLOAD_FAILED', 'INTERNAL_ERROR']).toContain((upload.json as { code?: string })?.code);
    } else {
      const upEnv = expectEnvelope(upload, 200);
      expectSchema('AccountAvatarResponse', upEnv.data);
      expect(typeof upEnv.data.avatar).toBe('string');
    }

    // S4 超限 413：Nest 的 multer limits 在读入内存前拦截（大小校验先于 Storage），
    // CI 无 Supabase 时同样 413
    const big = new Blob([new Uint8Array(2 * 1024 * 1024 + 1)], { type: 'image/png' });
    const bigForm = new FormData();
    bigForm.append('file', big, 'big.png');
    const tooLarge = await request(main, 'POST', '/account/avatar', { token: fx.adminToken, body: bigForm });
    expectError(tooLarge, 413, 'AVATAR_FILE_TOO_LARGE');

    const del = await request(main, 'DELETE', '/account/avatar', { token: fx.adminToken });
    hit(target, 'accountDeleteAvatar');
    const delEnv = expectEnvelope(del);
    expectSchema('AccountProfile', delEnv.data);
    expect(delEnv.data.avatar).toBeNull();
  });
});
