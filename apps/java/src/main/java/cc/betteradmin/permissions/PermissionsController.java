package cc.betteradmin.permissions;

import java.util.ArrayList;
import java.util.List;

import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.RestController;

import cc.betteradmin.api.PermissionsApi;
import cc.betteradmin.common.Permissions;
import cc.betteradmin.model.PermissionItem;
import cc.betteradmin.model.PermissionsList200Response;

/**
 * GET /api/permissions — 权限点全量字典（需登录，无权限位要求）。
 * 直接从 Permissions 常量枚举读取（编译期常量），不查询数据库。
 * bits 为数字（全契约唯一的数字位掩码特例）；EXPORT label 为中文「导出」（X1 以 Nest 口径）。
 */
@RestController
public class PermissionsController implements PermissionsApi {

	@Override
	public ResponseEntity<PermissionsList200Response> permissionsList() {
		List<PermissionItem> items = new ArrayList<>();
		for (Permissions.PermissionMeta meta : Permissions.ALL) {
			items.add(new PermissionItem()
					.value(meta.value())
					.label(meta.label())
					.bits((int) meta.bits())
					.icon(meta.icon()));
		}
		return ResponseEntity.ok(new PermissionsList200Response().data(items));
	}
}
