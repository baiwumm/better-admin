package cc.betteradmin.dict;

import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.List;

import org.jooq.DSLContext;
import org.springframework.dao.DataAccessException;
import org.jooq.impl.DSL;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import cc.betteradmin.common.BusinessException;
import cc.betteradmin.common.Ids;
import cc.betteradmin.common.PgErrors;
import cc.betteradmin.common.RequestBodies;
import cc.betteradmin.jooq.tables.DictItems;
import cc.betteradmin.jooq.tables.DictTypes;
import cc.betteradmin.logs.LogsWriter;
import cc.betteradmin.model.DictItem;
import cc.betteradmin.model.DictType;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

/**
 * 字典领域服务——与 Nest 的 modules/dict/dict.service.ts 同逻辑：
 * 类型 code 唯一（409 DICT_TYPE_CODE_EXISTS）、类型删除前行锁 + 在用 409、
 * 项 value/label 类型内唯一、项列表 sort 升序 + createdAt/id 兜底。
 */
@Service
public class DictService {

	private static final Logger log = LoggerFactory.getLogger(DictService.class);
	private static final DictTypes DICT_TYPES = DictTypes.DICT_TYPES;
	private static final DictItems DICT_ITEMS = DictItems.DICT_ITEMS;

	private final DSLContext dsl;
	private final LogsWriter logsWriter;
	private final ObjectMapper objectMapper = new ObjectMapper();

	public DictService(DSLContext dsl, LogsWriter logsWriter) {
		this.dsl = dsl;
		this.logsWriter = logsWriter;
	}

	private DictType toTypeView(cc.betteradmin.jooq.tables.records.DictTypesRecord row) {
		DictType view = new DictType();
		view.setId(row.getId());
		view.setCode(row.getCode());
		view.setName(row.getName());
		view.setDescription(row.getDescription());
		view.setCreatedAt(row.getCreatedAt());
		view.setUpdatedAt(row.getUpdatedAt());
		return view;
	}

	private DictItem toItemView(cc.betteradmin.jooq.tables.records.DictItemsRecord row) {
		DictItem view = new DictItem();
		view.setId(row.getId());
		view.setTypeCode(row.getTypeCode());
		view.setValue(row.getValue());
		view.setLabel(row.getLabel());
		view.setI18nKey(row.getI18nKey());
		view.setSort(row.getSort());
		view.setEnabled(row.getEnabled());
		return view;
	}

	private void writeLog(String action, String operatorId, String detailJson) {
		try {
			logsWriter.recordOperationLog(action, operatorId, detailJson);
		} catch (Exception e) {
			log.error("[dict] 写入日志失败", e);
		}
	}

	private String toJson(Object detail) {
		try {
			return objectMapper.writeValueAsString(detail);
		} catch (Exception e) {
			return null;
		}
	}

	/* ---------------- Dict Types ---------------- */

	/** 无 sort 字段：创建时间降序（新类型在前），id 兜底。 */
	public List<DictType> listTypes() {
		return dsl.selectFrom(DICT_TYPES)
				.orderBy(DICT_TYPES.CREATED_AT.desc(), DICT_TYPES.ID.desc())
				.fetch()
				.stream().map(this::toTypeView).toList();
	}

	public DictType getType(String code) {
		var row = dsl.selectFrom(DICT_TYPES).where(DICT_TYPES.CODE.eq(code)).fetchOne();
		if (row == null) {
			throw new BusinessException(404, "DICT_TYPE_NOT_FOUND", "字典类型不存在");
		}
		return toTypeView(row);
	}

	@Transactional
	public DictType createType(cc.betteradmin.model.DictTypeCreateRequest dto, String operatorId) {
		try {
			var row = dsl.insertInto(DICT_TYPES)
					.set(DICT_TYPES.ID, Ids.nextId())
					.set(DICT_TYPES.CODE, dto.getCode())
					.set(DICT_TYPES.NAME, dto.getName())
					.set(DICT_TYPES.DESCRIPTION, dto.getDescription())
					.set(DICT_TYPES.CREATED_AT, OffsetDateTime.now())
					.set(DICT_TYPES.UPDATED_AT, OffsetDateTime.now())
					.returning()
					.fetchOne();
			writeLog("dict_type.create", operatorId, toJson(java.util.Map.of("code", row.getCode())));
			return toTypeView(row);
		} catch (DataAccessException err) {
			BusinessException mapped = PgErrors.translateDictWrite(err);
			if (mapped != null) {
				throw mapped;
			}
			throw err;
		}
	}

	@Transactional
	public DictType updateType(String code, cc.betteradmin.model.DictTypeUpdateRequest dto, String operatorId) {
		var existing = dsl.selectFrom(DICT_TYPES).where(DICT_TYPES.CODE.eq(code)).fetchOne();
		if (existing == null) {
			throw new BusinessException(404, "DICT_TYPE_NOT_FOUND", "字典类型不存在");
		}
		JsonNode body = RequestBodies.currentJson();
		String description = RequestBodies.has(body, "description")
				? dto.getDescription()
				: existing.getDescription();
		try {
			var row = dsl.update(DICT_TYPES)
					.set(DICT_TYPES.NAME, dto.getName() != null ? dto.getName() : existing.getName())
					// 未传保持原值；显式 null 清空（presence 判定）
					.set(DICT_TYPES.DESCRIPTION, description)
					.set(DICT_TYPES.UPDATED_AT, OffsetDateTime.now())
					.where(DICT_TYPES.CODE.eq(code))
					.returning()
					.fetchOne();
			writeLog("dict_type.update", operatorId, toJson(java.util.Map.of("code", code)));
			return toTypeView(row);
		} catch (DataAccessException err) {
			BusinessException mapped = PgErrors.translateDictWrite(err);
			if (mapped != null) {
				throw mapped;
			}
			throw err;
		}
	}

	/** 先锁父行再计数删除：与新增字典项的 FK 校验串行化。 */
	@Transactional
	public Void deleteType(String code, String operatorId) {
		dsl.transactionResult(config -> {
			var ctx = config.dsl();
			var existing = ctx.selectFrom(DICT_TYPES).where(DICT_TYPES.CODE.eq(code)).forUpdate().fetchOne();
			if (existing == null) {
				throw new BusinessException(404, "DICT_TYPE_NOT_FOUND", "字典类型不存在");
			}
			long cnt = ctx.select(DSL.count()).from(DICT_ITEMS).where(DICT_ITEMS.TYPE_CODE.eq(code))
					.fetchOne(0, long.class);
			if (cnt > 0) {
				throw new BusinessException(409, "DICT_TYPE_IN_USE", "该字典类型下仍有字典项，无法删除");
			}
			ctx.deleteFrom(DICT_TYPES).where(DICT_TYPES.CODE.eq(code)).execute();
			return null;
		});
		writeLog("dict_type.delete", operatorId, toJson(java.util.Map.of("code", code)));
		return null;
	}

	/* ---------------- Dict Items ---------------- */

	/** sort 为枚举序语义（小在前），createdAt 降序 + id 兜底。 */
	public List<DictItem> listItems(String typeCode) {
		if (!dsl.fetchExists(dsl.selectFrom(DICT_TYPES).where(DICT_TYPES.CODE.eq(typeCode)))) {
			throw new BusinessException(404, "DICT_TYPE_NOT_FOUND", "字典类型不存在");
		}
		return dsl.selectFrom(DICT_ITEMS)
				.where(DICT_ITEMS.TYPE_CODE.eq(typeCode))
				.orderBy(DICT_ITEMS.SORT.asc(), DICT_ITEMS.CREATED_AT.desc(), DICT_ITEMS.ID.desc())
				.fetch()
				.stream().map(this::toItemView).toList();
	}

	@Transactional
	public DictItem createItem(String typeCode, cc.betteradmin.model.DictItemCreateRequest dto, String operatorId) {
		if (dto.getSort() != null && dto.getSort() < 0) {
			throw BusinessException.validation();
		}
		var type = dsl.selectFrom(DICT_TYPES).where(DICT_TYPES.CODE.eq(typeCode)).fetchOne();
		if (type == null) {
			throw new BusinessException(404, "DICT_TYPE_NOT_FOUND", "字典类型不存在");
		}
		try {
			var row = dsl.insertInto(DICT_ITEMS)
					.set(DICT_ITEMS.ID, Ids.nextId())
					.set(DICT_ITEMS.TYPE_CODE, typeCode)
					.set(DICT_ITEMS.VALUE, dto.getValue())
					.set(DICT_ITEMS.LABEL, dto.getLabel())
					.set(DICT_ITEMS.I18N_KEY, dto.getI18nKey())
					.set(DICT_ITEMS.SORT, dto.getSort() == null ? 0 : dto.getSort())
					.set(DICT_ITEMS.ENABLED, dto.getEnabled() == null ? Boolean.TRUE : dto.getEnabled())
					.set(DICT_ITEMS.CREATED_AT, OffsetDateTime.now())
					.set(DICT_ITEMS.UPDATED_AT, OffsetDateTime.now())
					.returning()
					.fetchOne();
			writeLog("dict_item.create", operatorId, toJson(java.util.Map.of("typeCode", typeCode, "value", row.getValue())));
			return toItemView(row);
		} catch (DataAccessException err) {
			BusinessException mapped = PgErrors.translateDictWrite(err);
			if (mapped != null) {
				throw mapped;
			}
			throw err;
		}
	}

	@Transactional
	public DictItem updateItem(String id, cc.betteradmin.model.DictItemUpdateRequest dto, String operatorId) {
		if (dto.getSort() != null && dto.getSort() < 0) {
			throw BusinessException.validation();
		}
		var existing = dsl.selectFrom(DICT_ITEMS).where(DICT_ITEMS.ID.eq(id)).fetchOne();
		if (existing == null) {
			throw new BusinessException(404, "DICT_ITEM_NOT_FOUND", "字典项不存在");
		}
		JsonNode body = RequestBodies.currentJson();
		String i18nKey = RequestBodies.has(body, "i18nKey") ? dto.getI18nKey() : existing.getI18nKey();
		try {
			var row = dsl.update(DICT_ITEMS)
					.set(DICT_ITEMS.VALUE, dto.getValue() != null ? dto.getValue() : existing.getValue())
					.set(DICT_ITEMS.LABEL, dto.getLabel() != null ? dto.getLabel() : existing.getLabel())
					// 未传保持原值；显式 null 清空（presence 判定）
					.set(DICT_ITEMS.I18N_KEY, i18nKey)
					.set(DICT_ITEMS.SORT, dto.getSort() != null ? dto.getSort() : existing.getSort())
					.set(DICT_ITEMS.ENABLED, dto.getEnabled() != null ? dto.getEnabled() : existing.getEnabled())
					.set(DICT_ITEMS.UPDATED_AT, OffsetDateTime.now())
					.where(DICT_ITEMS.ID.eq(id))
					.returning()
					.fetchOne();
			writeLog("dict_item.update", operatorId, toJson(java.util.Map.of("id", id)));
			return toItemView(row);
		} catch (DataAccessException err) {
			BusinessException mapped = PgErrors.translateDictWrite(err);
			if (mapped != null) {
				throw mapped;
			}
			throw err;
		}
	}

	@Transactional
	public Void deleteItem(String id, String operatorId) {
		var existing = dsl.selectFrom(DICT_ITEMS).where(DICT_ITEMS.ID.eq(id)).fetchOne();
		if (existing == null) {
			throw new BusinessException(404, "DICT_ITEM_NOT_FOUND", "字典项不存在");
		}
		dsl.deleteFrom(DICT_ITEMS).where(DICT_ITEMS.ID.eq(id)).execute();
		writeLog("dict_item.delete", operatorId, toJson(java.util.Map.of("id", id)));
		return null;
	}
}
