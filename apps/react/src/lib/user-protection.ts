import { BUILTIN_ADMIN_USERNAME, SUPER_ADMIN_ROLE_CODE } from "./constants";

interface UserProtectionTarget {
  id: string;
  username: string;
  roles: readonly { code: string }[];
}

interface UserProtectionOperator {
  id: string;
  roles: readonly string[];
}

export function isSuperAdminOperator(
  operator: UserProtectionOperator | null,
): boolean {
  return operator?.roles.includes(SUPER_ADMIN_ROLE_CODE) ?? false;
}

/** 前端写操作保护：本人、内置 admin、非超管操作者视角下的 super_admin。 */
export function isProtectedUser(
  user: UserProtectionTarget,
  operator: UserProtectionOperator | null,
): boolean {
  return (
    user.id === operator?.id ||
    user.username === BUILTIN_ADMIN_USERNAME ||
    (user.roles.some((role) => role.code === SUPER_ADMIN_ROLE_CODE) &&
      !isSuperAdminOperator(operator))
  );
}
