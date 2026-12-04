import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { UserQueryDto } from '@/modules/users/dto/user-query.dto';

const { selectMock } = vi.hoisted(() => ({ selectMock: vi.fn() }));

vi.mock('@/db/client', () => ({
  db: { select: selectMock },
}));

import { UsersService } from '@/modules/users/users.service';

const PUBLIC_COLUMNS = [
  'id',
  'username',
  'email',
  'displayName',
  'avatar',
  'phone',
  'tags',
  'lastLoginAt',
  'website',
  'githubUsername',
  'xUsername',
  'deptId',
  'employeeNo',
  'employmentStatus',
  'entryDate',
  'gender',
  'status',
  'createdAt',
  'updatedAt',
];

function queryReturning(result: unknown[]) {
  return {
    from: vi.fn().mockReturnThis(),
    where: vi.fn().mockReturnThis(),
    orderBy: vi.fn().mockReturnThis(),
    limit: vi.fn().mockReturnThis(),
    offset: vi.fn().mockResolvedValue(result),
    then: (resolve: (value: unknown[]) => unknown, reject: (reason?: unknown) => unknown) =>
      Promise.resolve(result).then(resolve, reject),
  };
}

describe('用户查询显式列投影', () => {
  beforeEach(() => {
    selectMock.mockReset();
  });

  it('列表数据页只选择公开列', async () => {
    selectMock.mockImplementation((columns: object) =>
      queryReturning('total' in columns ? [{ total: 0 }] : []),
    );

    await new UsersService().findAll({ page: 1, pageSize: 10 } as UserQueryDto);

    const dataColumns = selectMock.mock.calls[1][0] as Record<string, unknown>;
    expect(Object.keys(dataColumns)).toEqual(PUBLIC_COLUMNS);
    expect(dataColumns).not.toHaveProperty('passwordHash');
    expect(dataColumns).not.toHaveProperty('tokenVersion');
    expect(dataColumns).not.toHaveProperty('deletedAt');
  });

  it('详情只选择公开列', async () => {
    selectMock.mockReturnValue(queryReturning([]));

    await expect(new UsersService().findOne('missing')).rejects.toMatchObject({
      response: { code: 'USER_NOT_FOUND' },
    });

    const detailColumns = selectMock.mock.calls[0][0] as Record<string, unknown>;
    expect(Object.keys(detailColumns)).toEqual(PUBLIC_COLUMNS);
  });
});
