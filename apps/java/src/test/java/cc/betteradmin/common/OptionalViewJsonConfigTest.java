package cc.betteradmin.common;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import org.junit.jupiter.api.Test;

import cc.betteradmin.model.MenuNode;
import cc.betteradmin.menus.MenuWriteNode;
import tools.jackson.databind.json.JsonMapper;

class OptionalViewJsonConfigTest {

	private final JsonMapper mapper = createMapper();

	@Test
	void menuTreeKeepsNullUserPermissions() throws Exception {
		MenuNode node = new MenuNode();
		node.setChildren(java.util.List.of());
		node.setUserPermissions(null);

		var json = mapper.readTree(mapper.writeValueAsString(node));
		assertTrue(json.has("userPermissions"));
		assertTrue(json.get("userPermissions").isNull());
	}

	@Test
	void menuWriteResponseOmitsTreeOnlyNullFieldsButKeepsOtherNulls() throws Exception {
		MenuWriteNode node = new MenuWriteNode();
		node.setChildren(null);
		node.setUserPermissions(null);
		node.setI18nKey(null);
		node.setTo(null);
		node.setParentId(null);

		var json = mapper.readTree(mapper.writeValueAsString(node));
		assertFalse(json.has("userPermissions"));
		assertFalse(json.has("children"));
		assertTrue(json.has("i18nKey"));
		assertTrue(json.get("i18nKey").isNull());
		assertTrue(json.has("to"));
		assertTrue(json.get("to").isNull());
		assertTrue(json.has("parentId"));
		assertTrue(json.get("parentId").isNull());
	}

	private static JsonMapper createMapper() {
		var builder = JsonMapper.builder();
		new OptionalViewJsonConfig().optionalViewNullOmitCustomizer().customize(builder);
		return builder.build();
	}
}
