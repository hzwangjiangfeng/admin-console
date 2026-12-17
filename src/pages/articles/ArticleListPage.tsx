import { usePermission } from '../../hooks/usePermission';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import {
  Alert,
  App,
  Button,
  Card,
  Checkbox,
  DatePicker,
  Dropdown,
  Form,
  Input,
  Modal,
  Popover,
  Select,
  Space,
  Table,
  Tag,
  Tooltip,
} from 'antd';
import type { TableProps } from 'antd';
import dayjs, { type Dayjs } from 'dayjs';
import 'dayjs/locale/zh-cn';
import { getArticles } from '../../api/articles.api';
import ArticleCoverImage from '../../components/articles/ArticleCoverImage';
import ArticlePreviewDrawer from '../../components/articles/ArticlePreviewDrawer';
import ArticleStatusTag from '../../components/articles/ArticleStatusTag';
import { getArticleRules, REVIEW_LABELS, STATUS_OPTIONS } from '../../constants/articleStatuses';
import ChannelQueryError from '../../components/channels/ChannelQueryError';
import { channelListOptions, useChannelListQuery } from '../../hooks/channels/useChannelQueries';
import { getChannelName } from '../../utils/channels';
import {
  useDeleteArticleMutation,
  useDeleteArticlesMutation,
  useArticleActionMutation,
  useArchiveArticlesMutation,
} from '../../hooks/articles/useArticleMutations';
import { useArticleListQuery } from '../../hooks/articles/useArticleQueries';
import { useSessionActive } from '../../hooks/useSessionActive';
import { PreferenceStorage } from '../../lib/PreferenceStorage';
import { articleToday } from '../../utils/articles/calendar';
import { createArticlesCsv, getArticleExportFilename } from '../../utils/articles/exportCsv';
import { normalizeArticleParams, serializeArticleParams } from '../../utils/articles/listParams';
import { createArticleListState } from '../../utils/articles/navigation';
import { downloadFile } from '../../utils/downloadFile';
import type {
  ArticleActionInput,
  ArticleDateField,
  ArticleListItem,
  ArticleListParams,
  ArticleStatus,
} from '../../types/articles';
import styles from './ArticlePages.module.css';

/* 批量操作 */
const BATCH_ACTIONS = ['archive', 'delete'] as const;
type BatchAction = (typeof BATCH_ACTIONS)[number];
const BATCH_ACTION_TEXT = {
  archive: { label: '下架', hint: '仅支持已发布文章' },
  delete: { label: '删除', hint: '仅支持草稿、已驳回和已下架文章' },
} satisfies Record<BatchAction, { label: string; hint: string }>;

/* CSV 导出限制 */
const MAX_EXPORT_ROWS = 1000;
const EXPORT_LIMIT_MESSAGE = `单次最多导出 ${MAX_EXPORT_ROWS} 篇文章，请缩小筛选范围`;

/* 筛选表单与日期选项 */
interface FilterValues {
  keyword: string;
  channelId?: number;
  status?: ArticleStatus;
  dateField: ArticleDateField;
  dates: [string, string] | null;
}

const DATE_FORMAT = 'YYYY-MM-DD';
const DATE_FIELD_OPTIONS = [
  { value: 'createdAt', label: '创建时间' },
  { value: 'updatedAt', label: '更新时间' },
];
const DATE_PRESETS = [
  { label: '今天', days: 1 },
  { label: '最近 7 天', days: 7 },
  { label: '最近 30 天', days: 30 },
].map(({ label, days }) => ({
  label,
  value: (): [Dayjs, Dayjs] => {
    const today = dayjs(articleToday());
    return [today.subtract(days - 1, 'day'), today];
  },
}));

/* 表格列显示和隐藏 */
// 定义可选列
const OPTIONAL_COLUMNS = {
  channelId: '所属频道',
  status: '状态',
  createdAt: '创建时间',
  updatedAt: '更新时间',
  coverUrl: '封面',
};
// 获取一个对象的所有属性名，并返回一个数组
const optionalColumnKeys = Object.keys(OPTIONAL_COLUMNS);

export default function ArticleListPage() {
  const { can } = usePermission();
  const batchActions = BATCH_ACTIONS.filter((action) => can(`article:${action}`));
  const { message } = App.useApp();

  /* 列表查询：按 URL 中的筛选、排序和分页条件加载文章 */
  // 获取 URL 查询参数
  const [search, setSearch] = useSearchParams();
  // 标准化查询参数
  const params = useMemo(() => normalizeArticleParams(search), [search]);
  // 获取文章列表数据
  const query = useArticleListQuery(params);
  // 获取频道列表数据
  const channels = useChannelListQuery();
  const channelListReady = channels.isSuccess && channels.fetchStatus === 'idle';
  // 检查 URL 中的 channelId 是否在频道列表中存在，如果不存在则提示用户
  const channelFilterMissing =
    channelListReady &&
    params.channelId !== null &&
    !channels.data.some(({ id }) => id === params.channelId);

  /* 页面导航：记录当前列表地址，供用户返回时恢复原来的列表 */
  // 因为 useSearchParams 拿不到当前路径，所以要用 useLocation 来获取完整的 URL 信息
  const location = useLocation();
  // 把列表地址包装成 { from: 列表地址 }，供 Link 跳转时传给目标页，方便用户返回原来的列表
  const from = createArticleListState(location);

  /* URL -> 筛选表单 */
  // 创建筛选表单实例
  const [form] = Form.useForm<FilterValues>();
  // 依赖完整的查询串，URL 的其他查询参数（翻页或排序）发生变化时，也强制重新同步表单，用列表当前的筛选条件覆盖尚未提交的输入。比如：
  // 1. 当前列表按 React 筛选，输入框里显示 React
  // 2. 你把输入框改成 Vue，但还没点“查询”
  // 3. 你点击第 2 页。URL 从 ?keyword=React&page=1 变成 ?keyword=React&page=2，只变了页码
  // 4. 这时表单会被强制同步，输入框又变回 React，覆盖了你未提交的 Vue
  const searchString = search.toString();
  // 当 URL 查询参数发生变化时，将最新的查询条件同步到 Ant Design 表单中，保证表单显示的内容与 URL 保持一致
  useEffect(() => {
    const { dateRange } = params;
    form.setFieldsValue({
      keyword: params.keyword,
      channelId: params.channelId ?? undefined,
      status: params.status ?? undefined,
      dateField: dateRange?.field ?? 'createdAt',
      dates: dateRange ? [dateRange.startDate, dateRange.endDate] : null,
    });
  }, [form, params, searchString]);

  /* 筛选表单 -> URL */
  // 查询：更新文章列表的部分查询参数，并同步到 URL，驱动当前组件按新条件重新渲染
  function changeParams(patch: Partial<ArticleListParams>) {
    setSearch(serializeArticleParams({ ...params, ...patch }), { flushSync: true });
  }
  // 提交筛选条件
  function submitFilters(values: FilterValues) {
    const [startDate, endDate] = values.dates ?? [];
    changeParams({
      keyword: (values.keyword ?? '').trim(),
      channelId: values.channelId ?? null,
      status: values.status ?? null,
      dateRange: startDate && endDate ? { field: values.dateField, startDate, endDate } : undefined,
      page: 1,
    });
  }
  // 重置：清空尚未提交的筛选输入，URL 查询参数全部恢复默认值，驱动当前组件按新条件重新渲染
  function resetParams() {
    form.setFieldsValue({
      keyword: '',
      channelId: undefined,
      status: undefined,
      dateField: 'createdAt',
      dates: null,
    });
    setSearch(new URLSearchParams(), { flushSync: true });
  }

  /* 文章预览 */
  // 正在预览的文章 ID
  const [previewId, setPreviewId] = useState<number | null>(null);
  // 记住用户点击的按钮，以便在关闭预览抽屉后把焦点返回到原来的按钮上
  const previewTrigger = useRef<HTMLElement | null>(null);

  /* 删除文章 */
  // 控制弹窗展示，null 表示不显示弹窗，非 null 表示打开弹窗并记录删除目标
  const [deleteId, setDeleteId] = useState<number | null>(null);
  // 删除文章的异步操作
  const deletion = useDeleteArticleMutation();
  // 记录待修正页码的列表查询字符串，null 表示没有待处理的分页修正
  const [repairSearch, setRepairSearch] = useState<string | null>(null);

  // 删除确认操作
  async function confirmDelete() {
    if (deleteId === null || deletion.isPending) return;
    try {
      await deletion.mutateAsync(deleteId);
    } catch {
      return;
    }
    // 关闭删除确认弹窗
    setDeleteId(null);
    // 等列表刷新完成后，检查一下页码是否需要修正
    setRepairSearch(searchString);
    // 显示成功提示，void 明确表示不等待消息关闭（省略其实也是一样的效果）
    void message.success('删除成功');
  }

  // 检查当前页码是否超过最大有效页码，如果超过则修正为最后一页
  useEffect(() => {
    if (repairSearch !== null && repairSearch !== searchString) {
      setRepairSearch(null);
    }
    // 详情审核或编辑也会让文章离开原来的状态筛选结果。
    if (!params.dateRange && !params.status && repairSearch !== searchString) return;
    if (query.fetchStatus !== 'idle' || !query.isSuccess) return;
    // 计算最后一个有效页码
    const lastPage = Math.max(1, Math.ceil(query.data.total / params.pageSize));
    // 清空分页修正任务，无论最终是否需要跳转，本次检查都已经完成
    setRepairSearch(null);
    // 只有当前页码超过最大有效页码时，才需要修正
    if (params.page > lastPage) {
      setSearch(serializeArticleParams({ ...params, page: lastPage }), { replace: true });
    }
  }, [
    repairSearch,
    query.fetchStatus,
    query.isSuccess,
    query.data,
    params,
    searchString,
    setSearch,
  ]);

  /* 单篇文章的提交审核、撤回审核和下架 */
  const statusUpdate = useArticleActionMutation();
  function changeArticleStatus(input: ArticleActionInput) {
    const label = input.action === 'archive' ? '下架' : REVIEW_LABELS[input.action];
    statusUpdate.mutate(input, {
      onSuccess: () => void message.success(`${label}成功`),
      onError: (error) => void message.error(error.message),
    });
  }

  /* 批量操作 */
  // 记录用户选中了哪些文章
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  // 记录当前准备执行什么操作，null 表示关闭弹窗
  const [batchAction, setBatchAction] = useState<BatchAction | null>(null);
  // 获取当前操作文案
  const batchActionLabel = batchAction === null ? '' : BATCH_ACTION_TEXT[batchAction].label;
  // 当 URL 查询参数发生变化时，清空批量选择并关闭弹窗，避免翻页或筛选后保留之前的选择
  useEffect(() => {
    setSelectedIds([]);
    setBatchAction(null);
  }, [searchString]);
  // 获取当前页面的文章数据
  const rows = query.data?.items ?? [];
  // 列表可能在后台刷新，批量操作以当前页仍然存在的选中项为准
  const selectedRows = rows.filter((row) => selectedIds.includes(row.id));
  // 用户勾选的文章中，仍然存在于当前页的文章 ID 列表
  // 为什么需要 selectedIds 和 visibleSelectedIds 两个变量？因为使用了 TanStack Query，列表数据可能在用户没有进行任何操作的情况下发生变化
  const visibleSelectedIds = selectedRows.map((row) => row.id);
  // 判断允许执行哪些批量操作
  const batchEligible = {
    delete: selectedRows.every((row) => getArticleRules(row.status).delete),
    archive: selectedRows.every((row) => getArticleRules(row.status).archive),
  };

  // 批量删除的异步操作
  const batchDeletion = useDeleteArticlesMutation();
  // 批量状态更新的异步操作
  const batchStatusUpdate = useArchiveArticlesMutation();

  // 是否有批量请求正在执行
  const batchPending = batchDeletion.isPending || batchStatusUpdate.isPending;
  const listActionsUnavailable =
    query.isFetching ||
    query.isError ||
    statusUpdate.isPending ||
    deletion.isPending ||
    batchPending;
  // 所有批量操作共用的禁用条件
  const batchActionDisabled = visibleSelectedIds.length === 0 || listActionsUnavailable;

  // 处理用户打开确认弹窗后，列表数据又发生变化的情况
  // 场景一：文章离开当前页
  // 场景二：文章状态发生变化
  const batchTargetsChanged =
    batchAction !== null &&
    (visibleSelectedIds.length !== selectedIds.length || !batchEligible[batchAction]);
  // 最终确认按钮状态
  const confirmBatchActionDisabled = batchActionDisabled || batchTargetsChanged;

  // 打开批量操作弹窗
  function openBatchAction(action: BatchAction) {
    // 将当前页的有效勾选项带入弹窗
    setSelectedIds(visibleSelectedIds);
    // 记录要执行的操作，同时打开对应的确认弹窗
    setBatchAction(action);
  }

  async function confirmBatchAction() {
    if (batchAction === null || confirmBatchActionDisabled) return;

    try {
      const result =
        batchAction === 'delete'
          ? await batchDeletion.mutateAsync(selectedIds)
          : await batchStatusUpdate.mutateAsync(selectedIds);
      const succeededIds = 'deletedIds' in result ? result.deletedIds : result.updatedIds;
      // 关闭批量确认弹窗
      setBatchAction(null);
      if (succeededIds.length === 0) {
        void message.error(`批量${batchActionLabel}失败，请重试`);
        return;
      }

      // 移除操作成功的文章 ID，保留失败项
      setSelectedIds((ids) => ids.filter((id) => !succeededIds.includes(id)));
      if (batchAction === 'delete') setRepairSearch(searchString);

      if (result.failedIds.length > 0)
        void message.warning(
          `已${batchActionLabel} ${succeededIds.length} 篇，${result.failedIds.length} 篇失败`,
        );
      else void message.success(`已${batchActionLabel} ${succeededIds.length} 篇文章`);
    } catch {
      void message.error(`批量${batchActionLabel}请求异常，请刷新列表后确认结果`);
    }
  }

  /* 导出 CSV */
  const queryClient = useQueryClient();
  // 是否正在导出 CSV 文件，避免数据请求和处理过程中重复点击
  const [isExporting, setIsExporting] = useState(false);
  const isSessionActive = useSessionActive();
  const matchingCount = query.data?.total ?? 0;
  const exportLimitExceeded = matchingCount > MAX_EXPORT_ROWS;
  const exportUnavailable =
    listActionsUnavailable ||
    isExporting ||
    !channels.isSuccess ||
    channels.isFetching ||
    channelFilterMissing;
  const selectedExportDisabled = exportUnavailable || selectedRows.length === 0;
  const filteredExportDisabled = exportUnavailable || matchingCount === 0 || exportLimitExceeded;

  function downloadArticles(articles: ArticleListItem[]) {
    const currentChannels = queryClient.getQueryData(channelListOptions.queryKey);
    if (!currentChannels) return;
    // 创建一个包含 CSV 字符串的 Blob 对象（由浏览器提供，对应浏览器内存中的一块文件数据）
    // \uFEFF 帮助 Excel 正确识别 UTF-8 编码，避免中文乱码
    // 指定文件的 MIME 类型为 CSV，字符编码为 UTF-8
    const blob = new Blob(['\uFEFF', createArticlesCsv(articles, currentChannels)], {
      type: 'text/csv;charset=utf-8',
    });
    downloadFile(blob, getArticleExportFilename());
    void message.success(`已发起 ${articles.length} 篇文章的下载`);
  }

  // 导出 CSV 文件
  async function exportArticles(scope: 'selected' | 'filtered') {
    if (!can('article:export')) return;
    if (scope === 'selected' ? selectedExportDisabled : filteredExportDisabled) return;

    try {
      if (scope === 'selected') {
        // 直接导出当前页选中的文章，无需重新请求接口
        downloadArticles(selectedRows);
        return;
      }

      setIsExporting(true);
      // 重新请求文章列表接口，设置最大条数
      const { items, total } = await getArticles({ ...params, page: 1, pageSize: MAX_EXPORT_ROWS });
      // 由于导出操作可能需要较长时间，用户可能在等待期间切换了列表或退出登录
      if (!isSessionActive()) return;
      // 单次导出数量超过限制，或导出结果不完整，或没有符合条件的文章，都提示用户
      if (total > MAX_EXPORT_ROWS) {
        void message.error(EXPORT_LIMIT_MESSAGE);
      } else if (items.length !== total) {
        void message.error('导出数据不完整，请重试');
      } else if (total === 0) {
        void message.info('没有符合筛选条件的文章');
      } else {
        downloadArticles(items);
      }
    } catch {
      if (isSessionActive()) void message.error('导出失败，请重试');
    } finally {
      if (scope === 'filtered' && isSessionActive()) setIsExporting(false);
    }
  }

  /* 表格列显示和隐藏 */
  // 隐藏列：从 localStorage 中读取
  const [hiddenColumns, setHiddenColumns] = useState<string[]>(() => {
    try {
      const saved: unknown = JSON.parse(PreferenceStorage.articleHiddenColumns.read() ?? '[]');
      // 滤掉不存在的列名
      return Array.isArray(saved) ? optionalColumnKeys.filter((key) => saved.includes(key)) : [];
    } catch {
      return [];
    }
  });
  // 保存隐藏列：同时保存到 useState 和 localStorage
  function saveHiddenColumns(keys: string[]) {
    setHiddenColumns(keys);
    PreferenceStorage.articleHiddenColumns.write(JSON.stringify(keys));
  }

  /* 定义表格列 */
  const columns: TableProps<ArticleListItem>['columns'] = [
    {
      title: '文章标题',
      dataIndex: 'title',
      render: (title: string, row) => (
        <Link to={`/admin/articles/${row.id}`} state={from} className={styles.titleLink}>
          {title}
        </Link>
      ),
    },
    {
      title: OPTIONAL_COLUMNS.coverUrl,
      dataIndex: 'coverUrl',
      hidden: hiddenColumns.includes('coverUrl'),
      width: 100,
      render: (coverUrl: ArticleListItem['coverUrl'], { title }) =>
        coverUrl ? <ArticleCoverImage src={coverUrl} alt={`《${title}》封面`} thumbnail /> : '—',
    },
    {
      title: OPTIONAL_COLUMNS.channelId,
      dataIndex: 'channelId',
      hidden: hiddenColumns.includes('channelId'),
      width: 130,
      render: (id: number) => (
        <Tag className={styles.channelTag} color="blue">
          {getChannelName(channels.data, id)}
        </Tag>
      ),
    },
    {
      title: OPTIONAL_COLUMNS.status,
      dataIndex: 'status',
      hidden: hiddenColumns.includes('status'),
      width: 110,
      render: (status: ArticleStatus) => <ArticleStatusTag status={status} />,
    },
    {
      title: OPTIONAL_COLUMNS.createdAt,
      dataIndex: 'createdAt',
      hidden: hiddenColumns.includes('createdAt'),
      width: 210,
      sorter: true,
      sortOrder:
        params.sortBy === 'createdAt' ? (params.sortOrder === 'desc' ? 'descend' : 'ascend') : null,
      render: (value: string) => new Date(value).toLocaleString('zh-CN', { hour12: false }),
    },
    {
      title: OPTIONAL_COLUMNS.updatedAt,
      dataIndex: 'updatedAt',
      hidden: hiddenColumns.includes('updatedAt'),
      width: 210,
      sorter: true,
      sortOrder:
        params.sortBy === 'updatedAt' ? (params.sortOrder === 'desc' ? 'descend' : 'ascend') : null,
      render: (value: string) => new Date(value).toLocaleString('zh-CN', { hour12: false }),
    },
    {
      title: '操作',
      key: 'actions',
      width: 320,
      render: (_, row) => {
        const { id, status, reviewRound } = row;
        const allowed = getArticleRules(status);
        const canApprove = allowed.approve && can('article:approve');
        const canReject = allowed.reject && can('article:reject');
        const statusButtonProps = {
          className: styles.statusAction,
          loading: statusUpdate.isPending && statusUpdate.variables?.id === id,
          disabled: statusUpdate.isPending || query.isFetching || batchPending,
        };
        let deleteHint;
        if (!allowed.delete) {
          deleteHint = status === 'published' ? '请先下架再删除' : '请先撤回审核再删除';
        }
        return (
          <Space>
            <Button
              type="link"
              aria-haspopup="dialog"
              style={{ paddingInline: 0 }}
              onClick={(event) => {
                // 保存当前绑定点击事件的 DOM 元素，也就是预览按钮
                previewTrigger.current = event.currentTarget;
                setPreviewId(id);
              }}
            >
              预览
            </Button>
            {allowed.edit && can('article:update') && (
              <Link to={`/admin/articles/${id}/edit`} state={from}>
                编辑
              </Link>
            )}
            {can('article:create') && (
              <Link
                to={`/admin/articles/new?copyFrom=${id}`}
                state={from}
                aria-label={`复制《${row.title}》`}
              >
                复制
              </Link>
            )}
            {(canApprove || canReject) && (
              <Link to={`/admin/articles/${id}`} state={from}>
                审核
              </Link>
            )}
            {allowed.submit && can('article:submit-review') && (
              <Button
                type="link"
                {...statusButtonProps}
                onClick={() => changeArticleStatus({ id, action: 'submit' })}
              >
                提交审核
              </Button>
            )}
            {allowed.withdraw && can('article:withdraw-review') && (
              <Button
                type="link"
                {...statusButtonProps}
                onClick={() => changeArticleStatus({ id, action: 'withdraw', reviewRound })}
              >
                撤回审核
              </Button>
            )}
            {allowed.archive && can('article:archive') && (
              <Button
                type="link"
                {...statusButtonProps}
                onClick={() => changeArticleStatus({ id, action: 'archive' })}
              >
                下架
              </Button>
            )}
            {can('article:delete') && (
              <span title={deleteHint}>
                <Button
                  type="link"
                  danger
                  disabled={!allowed.delete || batchPending}
                  aria-description={deleteHint}
                  aria-label={`删除《${row.title}》`}
                  onClick={() => {
                    deletion.reset(); // 关掉上一次的错误提示
                    setDeleteId(id);
                  }}
                >
                  删除
                </Button>
              </span>
            )}
          </Space>
        );
      },
    },
  ];

  // 为行选择框和自适应的标题列预留 220px，再加上其余可见列的宽度
  const scrollWidth = columns.reduce(
    (width, column) =>
      width + (!column.hidden && typeof column.width === 'number' ? column.width : 0),
    220,
  );

  /* 渲染表格数据 */
  return (
    <section>
      {/* 页面头部：标题、简介和新增文章入口 */}
      <div className={styles.pageHeader}>
        <div>
          <div className={styles.eyebrow}>CONTENT MANAGEMENT</div>
          <h1>文章列表</h1>
          <p className={styles.subtitle}>整理想法，发布内容，让每一篇文章都易于找到。</p>
        </div>
        {can('article:create') && (
          <Link to="/admin/articles/new" state={from}>
            <Button type="primary" size="large">
              新增文章
            </Button>
          </Link>
        )}
      </div>

      <ChannelQueryError query={channels} className={styles.notice} />
      {channelFilterMissing && (
        <Alert
          className={styles.notice}
          type="warning"
          title="频道不存在"
          action={
            <Button onClick={() => changeParams({ channelId: null, page: 1 })}>清除频道筛选</Button>
          }
        />
      )}

      {/* 筛选表单：提交后同步到 URL */}
      <Card className={styles.panel}>
        <Form form={form} layout="inline" onFinish={submitFilters} className={styles.filters}>
          <Form.Item label="标题关键词" name="keyword">
            <Input placeholder="搜索文章标题" allowClear style={{ width: 180, maxWidth: '100%' }} />
          </Form.Item>
          <Form.Item label="所属频道" name="channelId">
            <Select
              options={channels.data?.map(({ id, name }) => ({ value: id, label: name }))}
              loading={channels.isFetching}
              disabled={!channels.data}
              placeholder="全部频道"
              allowClear
              style={{ minWidth: 150 }}
            />
          </Form.Item>
          <Form.Item label="状态" name="status">
            <Select
              allowClear
              virtual={false}
              options={STATUS_OPTIONS}
              placeholder="全部状态"
              style={{ minWidth: 130 }}
            />
          </Form.Item>
          <div className={styles.dateFilters}>
            <Form.Item label="时间类型" name="dateField">
              <Select options={DATE_FIELD_OPTIONS} virtual={false} style={{ minWidth: 130 }} />
            </Form.Item>
            <Form.Item
              label="日期范围"
              name="dates"
              htmlFor="article-date-start"
              trigger="onCalendarChange"
              validateTrigger={[]}
              getValueFromEvent={(_, dates: [string, string]) => dates}
              getValueProps={(dates: FilterValues['dates']) => ({
                value:
                  dates?.map((date) => (date ? dayjs(new Date(`${date}T00:00:00`)) : null)) ?? null,
              })}
              rules={[
                {
                  validator: async (_, dates: FilterValues['dates']) => {
                    const [start, end] = dates ?? [];
                    if (!start && !end) return;
                    if (!start || !end) throw new Error('请选择开始日期和结束日期');
                    if (start > end) throw new Error('开始日期不能晚于结束日期');
                  },
                },
              ]}
            >
              <DatePicker.RangePicker
                id={{ start: 'article-date-start', end: 'article-date-end' }}
                placeholder={['开始日期', '结束日期']}
                format={DATE_FORMAT}
                allowEmpty={[true, true]}
                order={false}
                presets={DATE_PRESETS}
                style={{ width: 256, maxWidth: '100%' }}
              />
            </Form.Item>
            <Form.Item>
              <Space>
                <Button type="primary" htmlType="submit" aria-label="查询">
                  查询
                </Button>
                <Button htmlType="button" aria-label="重置" onClick={resetParams}>
                  重置
                </Button>
              </Space>
            </Form.Item>
          </div>
        </Form>
      </Card>

      {/* 查询错误提示：显示失败原因和重试按钮 */}
      {query.isError && (
        <Alert
          className={styles.notice}
          type="error"
          showIcon
          title={query.error.message}
          action={
            <Button aria-label="重试" onClick={() => void query.refetch()}>
              重试
            </Button>
          }
        />
      )}

      {/* 结果表格 */}
      <Card className={styles.panel}>
        <div className={styles.tableHeading}>
          <h2>全部文章</h2>
          <Space>
            <span className={styles.muted}>
              {query.isFetching && query.data ? '正在后台更新…' : '文章内容与发布记录'}
            </span>
            {can('article:export') && (
              <Dropdown
                trigger={['click']}
                menu={{
                  items: [
                    {
                      key: 'selected',
                      label: `导出已选（${selectedRows.length} 篇）`,
                      disabled: selectedExportDisabled,
                      onClick: () => void exportArticles('selected'),
                    },
                    {
                      key: 'filtered',
                      label: (
                        <>
                          导出筛选结果（{matchingCount} 篇）
                          {exportLimitExceeded && (
                            <span className={styles.exportLimit}>{EXPORT_LIMIT_MESSAGE}</span>
                          )}
                        </>
                      ),
                      disabled: filteredExportDisabled,
                      onClick: () => void exportArticles('filtered'),
                    },
                  ],
                }}
              >
                <Button loading={isExporting} disabled={isExporting} aria-haspopup="menu">
                  导出 CSV
                </Button>
              </Dropdown>
            )}
            <Popover
              trigger="click"
              placement="bottomRight"
              destroyOnHidden
              getPopupContainer={(trigger) => trigger.parentElement!}
              title="显示列"
              content={
                <div className={styles.columnSettings}>
                  <Checkbox checked disabled>
                    文章标题（必选）
                  </Checkbox>
                  {Object.entries(OPTIONAL_COLUMNS).map(([key, label]) => (
                    <Checkbox
                      key={key}
                      checked={!hiddenColumns.includes(key)}
                      onChange={(event) =>
                        saveHiddenColumns(
                          event.target.checked
                            ? hiddenColumns.filter((item) => item !== key)
                            : [...hiddenColumns, key],
                        )
                      }
                    >
                      {label}
                    </Checkbox>
                  ))}
                  <Checkbox checked disabled>
                    操作（必选）
                  </Checkbox>
                  <Button
                    size="small"
                    disabled={!hiddenColumns.length}
                    onClick={() => saveHiddenColumns([])}
                  >
                    恢复默认
                  </Button>
                </div>
              }
            >
              <Button>列设置</Button>
            </Popover>
          </Space>
        </div>
        {/* 批量操作栏：当前页至少有一篇文章被勾选时才显示 */}
        {visibleSelectedIds.length > 0 && (
          <div className={styles.selectionBar}>
            <div className={styles.selectionHeader}>
              <span role="status" className={styles.selectionCount}>
                已选择 {visibleSelectedIds.length} 项
              </span>
              <Button
                type="link"
                disabled={batchAction !== null || batchPending}
                onClick={() => setSelectedIds([])}
              >
                取消选择
              </Button>
            </div>
            <Space wrap>
              {batchActions.map((action) => {
                const label = `批量${BATCH_ACTION_TEXT[action].label}`;
                const hint = batchEligible[action] ? undefined : BATCH_ACTION_TEXT[action].hint;
                return (
                  <Tooltip
                    key={action}
                    title={hint}
                    trigger={hint ? ['hover', 'focus'] : []}
                    destroyOnHidden
                  >
                    {/* 禁用按钮由外层元素接收悬停和键盘焦点。 */}
                    <span
                      className={hint ? styles.batchActionTooltip : undefined}
                      tabIndex={hint ? 0 : undefined}
                      role={hint ? 'group' : undefined}
                      aria-label={hint ? label : undefined}
                      aria-description={hint}
                    >
                      <Button
                        danger={action === 'delete'}
                        disabled={
                          batchActionDisabled || batchAction !== null || !batchEligible[action]
                        }
                        aria-description={hint}
                        onClick={() => openBatchAction(action)}
                      >
                        {label}
                      </Button>
                    </span>
                  </Tooltip>
                );
              })}
            </Space>
          </div>
        )}
        <Table<ArticleListItem>
          rowKey="id"
          columns={columns}
          dataSource={rows}
          rowSelection={
            batchActions.length || can('article:export')
              ? {
                  selectedRowKeys: visibleSelectedIds, // 配合 Table 中的 rowKey="id"，控制哪些行被选中
                  onChange: (_, selected) => setSelectedIds(selected.map((row) => row.id)), // 用户勾选或取消勾选时，保存选中的文章 ID
                  getTitleCheckboxProps: () => ({ 'aria-label': '全选当前页' }), // 配置表头全选复选框的无障碍名称
                  getCheckboxProps: (row) => ({
                    'aria-label': `选择《${row.title}》`,
                    // 确认或执行批量操作期间固定选择，避免目标变化
                    disabled: batchAction !== null || batchPending,
                  }),
                }
              : undefined
          }
          loading={query.isPending}
          locale={{ emptyText: '暂无文章' }}
          sortDirections={['ascend', 'descend', 'ascend']}
          scroll={{ x: scrollWidth }}
          pagination={{
            current: params.page,
            pageSize: params.pageSize,
            total: query.data?.total ?? 0,
            showSizeChanger: true,
            pageSizeOptions: [...new Set([10, 20, 50, params.pageSize])].sort((a, b) => a - b),
            showTotal: (total) => `共 ${total} 篇`,
          }}
          onChange={(pagination, _filters, sorter, extra) => {
            if (extra.action === 'paginate')
              changeParams({
                page: pagination.pageSize !== params.pageSize ? 1 : (pagination.current ?? 1),
                pageSize: pagination.pageSize ?? 10,
              });
            if (extra.action === 'sort') {
              const value = Array.isArray(sorter) ? sorter[0] : sorter;
              if (value.field === 'createdAt' || value.field === 'updatedAt')
                changeParams({
                  page: 1,
                  sortBy: value.field,
                  sortOrder: value.order === 'ascend' ? 'asc' : 'desc',
                });
            }
          }}
        />
      </Card>

      {/* 预览抽屉 */}
      <ArticlePreviewDrawer
        id={previewId}
        listState={from}
        onClose={() => setPreviewId(null)}
        // 在抽屉关闭动画结束后，把键盘焦点还给打开抽屉的那个预览按钮
        // preventScroll: true 让按钮获得焦点时，尽量不让浏览器因此滚动页面
        onAfterClose={() => previewTrigger.current?.focus({ preventScroll: true })}
      />

      {/* 删除确认弹窗：确认、取消和失败提示 */}
      <Modal
        title="删除文章"
        open={deleteId !== null}
        onOk={() => void confirmDelete()}
        onCancel={() => {
          if (!deletion.isPending) setDeleteId(null);
        }}
        okText="确认删除"
        cancelText="取消删除"
        confirmLoading={deletion.isPending}
        okButtonProps={{ danger: true, disabled: deletion.isPending, 'aria-label': '确认删除' }}
        cancelButtonProps={{ disabled: deletion.isPending, 'aria-label': '取消删除' }}
        closable={!deletion.isPending}
        mask={{ closable: !deletion.isPending }}
      >
        <p>确定删除这篇文章吗？此操作无法撤销。</p>
        {deletion.isError && <Alert type="error" title={deletion.error.message} />}
      </Modal>
      <Modal
        title={`批量${batchActionLabel}文章`}
        open={batchAction !== null}
        onOk={() => void confirmBatchAction()}
        onCancel={() => {
          if (!batchPending) setBatchAction(null);
        }}
        okText={`确认${batchActionLabel}`}
        cancelText={`取消${batchActionLabel}`}
        confirmLoading={batchPending}
        okButtonProps={{
          danger: batchAction === 'delete',
          disabled: confirmBatchActionDisabled,
          'aria-label': `确认${batchActionLabel}`,
        }}
        cancelButtonProps={{ disabled: batchPending, 'aria-label': `取消${batchActionLabel}` }}
        closable={!batchPending}
        mask={{ closable: !batchPending }}
      >
        <p>
          确定{batchActionLabel}选中的 {selectedIds.length} 篇文章吗？
          {batchAction === 'delete' && '此操作无法撤销。'}
        </p>
        {!batchPending && batchTargetsChanged && (
          <Alert type="warning" title={`待${batchActionLabel}文章已变更，请关闭弹窗后重新选择。`} />
        )}
      </Modal>
    </section>
  );
}
