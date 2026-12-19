import { ref } from "vue";
import { defineStore } from "pinia";

import {
  isLanguage,
  LANGUAGE_STORAGE_KEY,
  type Language,
  readStoredLanguage,
} from "@/i18n/config";
import { setGlobalLanguage } from "@/i18n";
import { useTabsStore } from "@/stores/tabs-store";

/** 同步 `<html lang>`（SPA 客户端渲染；语言切换后读屏与浏览器按新语言处理）。 */
function syncDocumentLanguage(value: Language) {
  if (typeof document !== "undefined") {
    document.documentElement.lang = value;
  }
}

/**
 * 语言偏好 store：localStorage 持久化（key: better-admin:language），
 * 切换时同步 vue-i18n 全局 locale（组件内 $t / useI18n 响应式更新）。
 */
export const useLanguageStore = defineStore("language", () => {
  const locale = ref<Language>(readStoredLanguage());

  syncDocumentLanguage(locale.value);

  function changeLanguage(next: Language) {
    if (!isLanguage(next)) return;

    locale.value = next;
    setGlobalLanguage(next);
    syncDocumentLanguage(next);

    // 标签标题快照为切换前语言下的取词结果，清空后回退实时菜单名称
    useTabsStore().clearTabsCache();

    try {
      localStorage.setItem(LANGUAGE_STORAGE_KEY, next);
    } catch {
      // 存储不可用时语言偏好仅会话内生效
    }
  }

  return { locale, changeLanguage };
});
