package cc.betteradmin.menus;

import java.util.List;

import com.fasterxml.jackson.annotation.JsonInclude;

import cc.betteradmin.model.MenuNode;

/** 写操作返回的基础菜单节点：仅省略 children / userPermissions，其他 nullable 字段仍输出 null。 */
public class MenuWriteNode extends MenuNode {

	@Override
	@JsonInclude(JsonInclude.Include.NON_NULL)
	public String getUserPermissions() {
		return super.getUserPermissions();
	}

	@Override
	@JsonInclude(JsonInclude.Include.NON_NULL)
	public List<MenuNode> getChildren() {
		return super.getChildren();
	}
}
