import type {
  DeptTreeNode,
  NoticeCreateInput,
  NoticeDetail,
  NoticeScope,
  NoticeUpdateInput,
  User,
} from "@/lib/api-types";

import { zodResolver } from "@hookform/resolvers/zod";
import {
  keepPreviousData,
  useInfiniteQuery,
  useMutation,
  useQuery,
} from "@tanstack/react-query";
import {
  Button,
  Calendar,
  DateField,
  DatePicker,
  Description,
  FieldError,
  Form,
  InputGroup,
  Label,
  Modal,
  Skeleton,
  Spinner,
  Switch,
  TextField,
  toast,
} from "@heroui/react";
import { parseDateTime } from "@internationalized/date";
import { Check, X } from "lucide-react";
import { Controller, useForm } from "react-hook-form";
import { useCallback, useEffect, useRef } from "react";
import { z } from "zod";

import { createNotice, fetchNoticeDetail, updateNotice } from "./notice-api";
import { NoticeScopeSelector } from "./notice-scope-selector";
import { RichTextEditor } from "./rich-text-editor";

import { fetchApiList } from "@/lib/api-client";
import { useTranslation } from "@/i18n";

/**
 * 公告发布/编辑弹窗（契约 v1.7.0）。
 *
 * - 内容为 Tiptap 富文本（RichTextEditor，提交 HTML）；
 * - 发布范围三粒度并集（NoticeScopeSelector，三类目标分别受控，
 *   「至少一项」校验失败经字段下方 FieldError 反馈）；
 * - 发布时间 DatePicker：缺省 = 立即发布；未来时间 = 定时草稿（@Cron 自动发布）；
 * - 编辑态由内部按 noticeId 拉取详情（含 scopes），列表行仅传 id——
 *   列表 Notice 不含 scopes，外层强转会丢范围数据；
 * - Modal 结构渲染在有 mutation 的内层组件（NoticeFormModal），
 *   保证 Modal.Footer 是 Modal.Dialog 的直接子元素（Body 滚动、Footer 固定）。
 */

export type NoticeFormMode = "create" | "edit";

export interface NoticeFormDialogProps {
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
  mode: NoticeFormMode;
  /** edit：被编辑公告的 id（详情由内部拉取）；create：null */
  noticeId: string | null;
  /** 全量组织树（范围选择器数据源） */
  tree: DeptTreeNode[];
  /** 保存成功回调（页面统一做缓存失效） */
  onSaved: (notice: NoticeDetail, mode: NoticeFormMode) => void;
}

const FORM_ID = "notice-form";

/** 标题长度上限（与后端 NoticeCreateDto @MaxLength(50) 对齐） */
const TITLE_MAX_LENGTH = 50;

/** ISO 时间戳 → 本地 "YYYY-MM-DDTHH:mm"（DatePicker minute 粒度的受控值） */
function toLocalMinuteInput(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);

  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");

  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/**
 * DatePicker 本地值 → 带本地时区偏移的 ISO 时间戳。
 * 无时区的 "YYYY-MM-DDTHH:mm" 会被服务端按**服务器时区**解释，
 * 服务器与用户时区不一致时定时发布时间漂移（契约 format: date-time 要求 RFC3339）。
 */
function toISOWithOffset(localMinute: string): string {
  if (!localMinute) return "";
  const d = new Date(localMinute);

  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(Math.abs(n)).padStart(2, "0");
  const offset = -d.getTimezoneOffset();
  const sign = offset >= 0 ? "+" : "-";

  return (
    `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` +
    `T${pad(d.getHours())}:${pad(d.getMinutes())}:00` +
    `${sign}${pad(Math.floor(offset / 60))}:${pad(offset % 60)}`
  );
}

const noticeFormSchema = z
  .object({
    title: z.string().trim().min(1).max(50),
    content: z.string().trim().min(1),
    // 发布范围：三类目标分别受控，并集语义
    scopeDeptIds: z.array(z.string()),
    scopePostIds: z.array(z.string()),
    scopeUserIds: z.array(z.string()),
    isTop: z.boolean(),
    /** "" = 立即发布 */
    publishDate: z.string(),
  })
  .refine(
    (v) =>
      v.scopeDeptIds.length + v.scopePostIds.length + v.scopeUserIds.length > 0,
    { message: "scopeRequired", path: ["scopeDeptIds"] },
  );

type NoticeFormValues = z.infer<typeof noticeFormSchema>;

export function NoticeFormDialog({
  isOpen,
  onOpenChange,
  mode,
  noticeId,
  tree,
  onSaved,
}: NoticeFormDialogProps) {
  return isOpen ? (
    <NoticeFormModal
      isOpen
      mode={mode}
      noticeId={noticeId}
      tree={tree}
      onOpenChange={onOpenChange}
      onSaved={onSaved}
    />
  ) : null;
}

interface NoticeFormProps {
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
  mode: NoticeFormMode;
  noticeId: string | null;
  tree: DeptTreeNode[];
  onSaved: (notice: NoticeDetail, mode: NoticeFormMode) => void;
}

function NoticeFormModal({
  isOpen,
  onOpenChange,
  mode,
  noticeId,
  tree,
  onSaved,
}: NoticeFormProps) {
  const { t } = useTranslation();
  const isEdit = mode === "edit";

  // 编辑态拉详情（含 scopes）：列表行 Notice 不带范围明细，不能强转使用
  const detailQuery = useQuery({
    queryKey: ["notices", "detail", noticeId ?? ""],
    queryFn: () => fetchNoticeDetail(noticeId!),
    enabled: isEdit && Boolean(noticeId),
    staleTime: 0,
  });
  const notice = detailQuery.data ?? null;

  const { control, handleSubmit, reset, setValue, trigger, watch } =
    useForm<NoticeFormValues>({
      resolver: zodResolver(noticeFormSchema),
      defaultValues: {
        title: "",
        content: "",
        scopeDeptIds: [],
        scopePostIds: [],
        scopeUserIds: [],
        isTop: false,
        publishDate: "",
      },
    });

  // 详情异步到达后回填：副作用必须走 useEffect（而非 useMemo——后者在渲染期间
  // 执行 setValue 会触发 react-hook-form 状态更新被 React 丢弃/不触发重渲染，
  // 导致「值已写入但界面不回显，保存却成功」：首次编辑详情异步到达尚能生效，
  // 再次编辑命中缓存、挂载首帧即有值必现）。reset 一次性整体回填，避免多次 setValue。
  const hasPrefilled = useRef(false);

  useEffect(() => {
    if (!notice || hasPrefilled.current) return;
    hasPrefilled.current = true;
    reset({
      title: notice.title,
      content: notice.content ?? "",
      scopeDeptIds: notice.scopes
        .filter((s) => s.scopeType === "dept")
        .map((s) => s.targetId),
      scopePostIds: notice.scopes
        .filter((s) => s.scopeType === "post")
        .map((s) => s.targetId),
      scopeUserIds: notice.scopes
        .filter((s) => s.scopeType === "user")
        .map((s) => s.targetId),
      isTop: notice.isTop,
      publishDate: toLocalMinuteInput(notice.publishTime),
    });
  }, [notice, reset]);

  // 数据源：岗位选项 + 人员候选（无限分页加载，第 51+ 条滚动加载，
  // 不再截断在首页 50 条——长列表组织的岗位/人员全量可选）
  const SCOPE_PAGE_SIZE = 50;
  // 键末尾的 "infinite" 维度不能省：用户表单用同源的 ["org","posts","options"] 做普通查询，
  // 两者数据形态不同（{ data, pagination } vs { pages, pageParams }），共用缓存会让后打开的
  // 一方读到不相容的形态——先开用户表单再开公告表单时，公告表单在构造观察者阶段即抛错
  const postOptionsQuery = useInfiniteQuery({
    queryKey: ["org", "posts", "options", "infinite"],
    queryFn: ({ pageParam }) =>
      fetchApiList<{
        id: string;
        name: string;
        deptPath: string;
        status: string;
      }>("/org/posts", { page: pageParam, pageSize: SCOPE_PAGE_SIZE }),
    initialPageParam: 1,
    getNextPageParam: (lastPage, allPages) =>
      allPages.length * SCOPE_PAGE_SIZE < lastPage.pagination.total
        ? allPages.length + 1
        : undefined,
    staleTime: 60_000,
    placeholderData: keepPreviousData,
  });
  const postOptions =
    postOptionsQuery.data?.pages.flatMap((page) => page.data) ?? [];
  const usersQuery = useInfiniteQuery({
    queryKey: ["users", "notice-scope-options"],
    queryFn: ({ pageParam }) =>
      fetchApiList<User>("/users", {
        page: pageParam,
        pageSize: SCOPE_PAGE_SIZE,
      }),
    initialPageParam: 1,
    getNextPageParam: (lastPage, allPages) =>
      allPages.length * SCOPE_PAGE_SIZE < lastPage.pagination.total
        ? allPages.length + 1
        : undefined,
    staleTime: 60_000,
    placeholderData: keepPreviousData,
  });
  const userOptions = usersQuery.data?.pages.flatMap((page) => page.data) ?? [];
  // ListBoxLoadMoreItem 进入视口可能连续触发，翻页中不重复 fetchNextPage
  const loadMorePosts = useCallback(() => {
    if (postOptionsQuery.hasNextPage && !postOptionsQuery.isFetchingNextPage) {
      void postOptionsQuery.fetchNextPage();
    }
  }, [postOptionsQuery]);
  const loadMoreUsers = useCallback(() => {
    if (usersQuery.hasNextPage && !usersQuery.isFetchingNextPage) {
      void usersQuery.fetchNextPage();
    }
  }, [usersQuery]);

  const mutation = useMutation({
    mutationFn: (values: NoticeFormValues) => {
      // 范围三粒度并集：选择器按类型分组，直接合成目标数组
      const scopeTargets: NoticeScope[] = [
        ...values.scopeDeptIds.map((targetId) => ({
          scopeType: "dept" as const,
          targetId,
          targetName: null,
        })),
        ...values.scopePostIds.map((targetId) => ({
          scopeType: "post" as const,
          targetId,
          targetName: null,
        })),
        ...values.scopeUserIds.map((targetId) => ({
          scopeType: "user" as const,
          targetId,
          targetName: null,
        })),
      ];

      if (isEdit) {
        const input: NoticeUpdateInput = {
          title: values.title,
          content: values.content,
          scopeTargets,
          isTop: values.isTop,
          publishTime: toISOWithOffset(values.publishDate) || null,
        };

        return updateNotice(noticeId!, input);
      }

      const input: NoticeCreateInput = {
        title: values.title,
        content: values.content,
        scopeTargets,
        isTop: values.isTop,
        publishTime: toISOWithOffset(values.publishDate) || null,
      };

      return createNotice(input);
    },
    // 提示反馈统一由 onSubmit 的 toast.promise 呈现；成功副作用保留在此
    onSuccess: (saved) => {
      onSaved(saved, mode);
      onOpenChange(false);
    },
    onError: (error) => {
      toast.danger(error instanceof Error ? error.message : String(error));
    },
  });

  // 校验失败由各字段下方 FieldError 呈现（react-hook-form errors → isInvalid），
  // 不再叠加 toast，避免同一错误双重反馈
  const onValid = handleSubmit((values) => {
    toast.promise(mutation.mutateAsync(values), {
      loading: t("features.notices.form.saving"),
      success: t(
        isEdit
          ? "features.notices.message.updated"
          : "features.notices.message.created",
      ),
      error: (error) =>
        error instanceof Error ? error.message : String(error),
    });
  });

  const onSubmit = (event: React.FormEvent) => void onValid(event);

  return (
    <Modal.Backdrop
      isKeyboardDismissDisabled
      isDismissable={false}
      isOpen={isOpen}
      onOpenChange={onOpenChange}
    >
      <Modal.Container>
        <Modal.Dialog className="sm:max-w-2xl">
          <Modal.CloseTrigger />
          <Modal.Header>
            <Modal.Heading>
              {t(
                isEdit
                  ? "features.notices.form.title.edit"
                  : "features.notices.form.title.create",
              )}
            </Modal.Heading>
          </Modal.Header>
          <Modal.Body>
            {isEdit && detailQuery.isLoading ? (
              /* 逼真骨架屏：对齐表单实际布局（标题/编辑器/范围/双列行） */
              <div aria-hidden className="flex flex-col gap-4">
                <Skeleton className="h-10 w-full rounded-2xl" />
                <div className="flex flex-col gap-2">
                  <Skeleton className="h-7 w-48 rounded-2xl" />
                  <Skeleton className="h-40 w-full rounded-2xl" />
                </div>
                <Skeleton className="h-16 w-full rounded-2xl" />
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <Skeleton className="h-12 w-full rounded-3xl" />
                  <Skeleton className="h-12 w-full rounded-3xl" />
                </div>
              </div>
            ) : (
              <Form
                className="flex flex-col gap-4"
                id={FORM_ID}
                // 校验统一交给 react-hook-form（aria 行为避免 required 抢聚焦阻断提交）
                validationBehavior="aria"
                onSubmit={onSubmit}
              >
                <Controller
                  control={control}
                  name="title"
                  render={({ field, fieldState }) => (
                    <TextField
                      isRequired
                      className="flex flex-col gap-1"
                      isInvalid={Boolean(fieldState.error)}
                      value={field.value ?? ""}
                      onBlur={field.onBlur}
                      onChange={field.onChange}
                    >
                      <Label>{t("features.notices.form.title")}</Label>
                      {/* Suffix 实时字数（上限与后端 @MaxLength(50) 对齐） */}
                      <InputGroup variant="secondary">
                        <InputGroup.Input
                          maxLength={TITLE_MAX_LENGTH}
                          placeholder={t(
                            "features.notices.form.titlePlaceholder",
                          )}
                        />
                        <InputGroup.Suffix className="text-xs text-muted">
                          {field.value?.length ?? 0}/{TITLE_MAX_LENGTH}
                        </InputGroup.Suffix>
                      </InputGroup>
                      {fieldState.error && (
                        <FieldError>
                          {t("features.notices.form.titleInvalid")}
                        </FieldError>
                      )}
                    </TextField>
                  )}
                />

                <Controller
                  control={control}
                  name="content"
                  render={({ field, fieldState }) => (
                    // FieldError 依赖父字段注入的 FieldErrorContext（isInvalid）才渲染，
                    // 必须放在字段组件内而非普通 div（编辑器语义由 ariaLabel 提供）
                    <TextField
                      isRequired
                      className="flex flex-col gap-1"
                      isInvalid={Boolean(fieldState.error)}
                    >
                      <Label>{t("features.notices.form.content")}</Label>
                      <RichTextEditor
                        ariaLabel={t("features.notices.form.content")}
                        value={field.value ?? ""}
                        onChange={field.onChange}
                      />
                      {fieldState.error && (
                        <FieldError>
                          {t("features.notices.form.contentRequired")}
                        </FieldError>
                      )}
                    </TextField>
                  )}
                />

                <Controller
                  control={control}
                  name="scopeDeptIds"
                  render={({ fieldState }) => (
                    // 同 content：借 TextField 提供字段上下文让 FieldError 生效；
                    // RAC 无通用 Field 原语，范围选择器为自定义复合控件，属既定例外
                    <TextField
                      isRequired
                      className="flex flex-col gap-1"
                      isInvalid={Boolean(fieldState.error)}
                    >
                      <Label>{t("features.notices.form.scope")}</Label>
                      <NoticeScopeSelector
                        deptIds={watch("scopeDeptIds") ?? []}
                        isError={Boolean(fieldState.error)}
                        postIds={watch("scopePostIds") ?? []}
                        posts={postOptions}
                        postsPaging={{
                          hasMore: postOptionsQuery.hasNextPage,
                          loading: postOptionsQuery.isFetchingNextPage,
                          loadMore: loadMorePosts,
                        }}
                        tree={tree}
                        userIds={watch("scopeUserIds") ?? []}
                        users={userOptions}
                        usersLoading={false}
                        usersPaging={{
                          hasMore: usersQuery.hasNextPage,
                          loading: usersQuery.isFetchingNextPage,
                          loadMore: loadMoreUsers,
                        }}
                        // setValue 默认不重跑校验（refine 的「至少一项」错误挂在
                        // scopeDeptIds 路径），三类粒度任一变化后统一 trigger
                        // 错误路径字段，即时清除已显示的 FieldError
                        onDeptIdsChange={(ids) => {
                          setValue("scopeDeptIds", ids);
                          void trigger("scopeDeptIds");
                        }}
                        onPostIdsChange={(ids) => {
                          setValue("scopePostIds", ids);
                          void trigger("scopeDeptIds");
                        }}
                        onUserIdsChange={(ids) => {
                          setValue("scopeUserIds", ids);
                          void trigger("scopeDeptIds");
                        }}
                      />
                    </TextField>
                  )}
                />

                <Controller
                  control={control}
                  name="publishDate"
                  render={({ field, fieldState }) => {
                    const dateValue = field.value
                      ? parseDateTime(field.value)
                      : null;

                    return (
                      <div className="flex flex-col gap-1">
                        <DatePicker
                          aria-label={t("features.notices.form.publishTime")}
                          className="w-full"
                          granularity="minute"
                          isInvalid={Boolean(fieldState.error)}
                          value={dateValue}
                          onChange={(value) =>
                            field.onChange(value ? value.toString() : "")
                          }
                        >
                          <Label>
                            {t("features.notices.form.publishTime")}
                          </Label>
                          <DateField.Group fullWidth className="bg-default">
                            <DateField.Input>
                              {(segment) => (
                                <DateField.Segment segment={segment} />
                              )}
                            </DateField.Input>
                            <DateField.Suffix>
                              <DatePicker.Trigger>
                                <DatePicker.TriggerIndicator />
                              </DatePicker.Trigger>
                            </DateField.Suffix>
                          </DateField.Group>
                          <DatePicker.Popover>
                            <Calendar
                              aria-label={t(
                                "features.notices.form.publishTime",
                              )}
                            >
                              <Calendar.Header>
                                <Calendar.YearPickerTrigger>
                                  <Calendar.YearPickerTriggerHeading />
                                  <Calendar.YearPickerTriggerIndicator />
                                </Calendar.YearPickerTrigger>
                                <Calendar.NavButton slot="previous" />
                                <Calendar.NavButton slot="next" />
                              </Calendar.Header>
                              <Calendar.Grid>
                                <Calendar.GridHeader>
                                  {(day) => (
                                    <Calendar.HeaderCell>
                                      {day}
                                    </Calendar.HeaderCell>
                                  )}
                                </Calendar.GridHeader>
                                <Calendar.GridBody>
                                  {(date) => <Calendar.Cell date={date} />}
                                </Calendar.GridBody>
                              </Calendar.Grid>
                              <Calendar.YearPickerGrid>
                                <Calendar.YearPickerGridBody>
                                  {({ year }) => (
                                    <Calendar.YearPickerCell year={year} />
                                  )}
                                </Calendar.YearPickerGridBody>
                              </Calendar.YearPickerGrid>
                            </Calendar>
                          </DatePicker.Popover>
                        </DatePicker>
                        {fieldState.error ? (
                          <FieldError>
                            {t("features.notices.form.publishTimeInvalid")}
                          </FieldError>
                        ) : (
                          <Description>
                            {t("features.notices.form.publishTimeHint")}
                          </Description>
                        )}
                      </div>
                    );
                  }}
                />

                <Controller
                  control={control}
                  name="isTop"
                  render={({ field }) => (
                    <div className="flex items-center justify-between gap-3 rounded-3xl border border-border px-3 py-2">
                      <Label>{t("features.notices.form.isTop")}</Label>
                      <Switch
                        aria-label={t("features.notices.form.isTop")}
                        isSelected={field.value}
                        onChange={(selected) => field.onChange(selected)}
                      >
                        {({ isSelected }) => (
                          <Switch.Content>
                            <Switch.Control>
                              <Switch.Thumb>
                                <Switch.Icon>
                                  {isSelected ? (
                                    <Check className="size-3 text-inherit opacity-100" />
                                  ) : (
                                    <X className="size-3 text-inherit opacity-70" />
                                  )}
                                </Switch.Icon>
                              </Switch.Thumb>
                            </Switch.Control>
                          </Switch.Content>
                        )}
                      </Switch>
                    </div>
                  )}
                />
              </Form>
            )}
          </Modal.Body>

          <Modal.Footer className="w-full">
            <Button slot="close" variant="secondary">
              {t("common.cancel")}
            </Button>
            <Button
              form={FORM_ID}
              isDisabled={isEdit && detailQuery.isLoading}
              isPending={mutation.isPending}
              type="submit"
            >
              {({ isPending }) =>
                isPending ? (
                  <>
                    <Spinner color="current" size="sm" />
                    {t("features.notices.form.saving")}
                  </>
                ) : (
                  t("common.confirm")
                )
              }
            </Button>
          </Modal.Footer>
        </Modal.Dialog>
      </Modal.Container>
    </Modal.Backdrop>
  );
}
