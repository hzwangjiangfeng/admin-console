import { useEffect, useRef, useState } from 'react';
import { Button, Form, Input, Select, Space } from 'antd';
import type { ArticleFormValues, ApiErrorResponse } from '../../types/articles';
import type { Channel } from '../../types/channels';
import { canSelectChannel, getChannelName } from '../../utils/channels';
import { validateArticleInput } from '../../utils/articles/validation';
import ArticleCoverUpload from './ArticleCoverUpload';
import ArticleMarkdownEditor from './ArticleMarkdownEditor';
export interface ArticleFormProps {
  initialValues: Partial<ArticleFormValues>;
  channels: readonly Channel[] | undefined;
  retainedChannelId?: number;
  isSubmitting: boolean;
  fieldErrors?: ApiErrorResponse['fieldErrors'];
  onDirtyChange?(isDirty: boolean): void;
  onSubmit(values: ArticleFormValues): Promise<void>;
  onCancel(): void;
}
export default function ArticleForm({
  initialValues,
  channels, // 频道列表数据
  retainedChannelId, // 保留的频道 ID，用于编辑时显示原来的频道（即使该频道被禁用）
  isSubmitting,
  fieldErrors,
  onDirtyChange,
  onSubmit,
  onCancel,
}: ArticleFormProps) {
  // 创建表单实例
  const [form] = Form.useForm<ArticleFormValues>();
  // 保存初始值的快照，能够跨渲染保持同一个引用，且初始化只执行一次，作为一个稳定的比较基准，用于比较表单是否被修改
  const initialSnapshot = useRef(initialValues);

  // 当前封面上传是否存在待处理的上传任务，用于禁用提交按钮
  const [coverPending, setCoverPending] = useState(false);
  // 封面上传当前是否还有待处理的上传任务，用于禁止提交文章表单和未保存离开提醒的判断
  const coverPendingRef = useRef(false);

  function reportDirty(values: Partial<ArticleFormValues>) {
    const initial = initialSnapshot.current;
    const content = (values.content ?? '').replace(/\r\n?/g, '\n');
    const initialContent = (initial.content ?? '').replace(/\r\n?/g, '\n');
    onDirtyChange?.(
      // 有一个正在上传的文件，也会被视为有未保存修改
      coverPendingRef.current ||
        (values.title ?? '') !== (initial.title ?? '') ||
        values.channelId !== initial.channelId ||
        content !== initialContent ||
        (values.coverUrl ?? null) !== (initial.coverUrl ?? null),
    );
  }

  function handleCoverPendingChange(pending: boolean) {
    coverPendingRef.current = pending;
    setCoverPending(pending);
    reportDirty(form.getFieldsValue());
  }

  // 频道上下文：包含频道列表和保留的频道 ID，用于表单校验
  const channelContext = channels && { channels, retainedChannelId };
  // 生成频道下拉列表选项：剔除已禁用的频道，除非它是保留的频道
  const channelOptions = channels
    ?.filter((channel) => canSelectChannel(channel, retainedChannelId))
    .map(({ id, name, enabled }) => ({ value: id, label: enabled ? name : `${name}（已禁用）` }));

  // 处理后端返回的字段错误：如果后端返回了字段校验错误，就把这些错误显示在对应的表单字段下方
  useEffect(() => {
    if (fieldErrors)
      form.setFields(
        (['title', 'channelId', 'content', 'coverUrl'] as const) // 定义需要检查的字段
          .filter((name) => fieldErrors[name]) // 筛选出存在错误的字段
          .map((name) => ({ name, errors: fieldErrors[name] })), // 转换成 Ant Design 要求的错误结构
      );
  }, [form, fieldErrors]);
  // 定义字段校验规则
  const rule = (field: keyof ArticleFormValues) => ({
    validator: async (_rule: unknown, value: unknown) => {
      const result = validateArticleInput({ [field]: value }, 'update', channelContext);
      if (!result.ok)
        throw new Error(result.fieldErrors[field]?.[0] ?? result.formError ?? '请检查输入');
    },
  });

  /* 渲染表单 */
  return (
    <Form
      form={form}
      layout="vertical"
      initialValues={initialValues}
      disabled={isSubmitting}
      // 当表单值发生变化时，比较当前值与初始值，判断是否有未保存的修改，并调用父组件传入的 onDirtyChange 回调
      onValuesChange={(_, values) => reportDirty(values)}
      // 表单校验通过后，执行完整数据校验并调用父组件的提交函数
      onFinish={async (values) => {
        // 提交时同步检查最新状态
        if (coverPendingRef.current) return;
        const result = validateArticleInput(values, 'create');
        if (channels && result.ok) await onSubmit(result.values);
      }}
      requiredMark={false}
    >
      {/* 标题：填写并校验文章标题 */}
      <Form.Item label="标题" name="title" rules={[rule('title')]}>
        <Input placeholder="为文章起一个清晰的标题" />
      </Form.Item>

      {/* 频道：从下拉列表选择文章所属频道 */}
      <Form.Item label="所属频道" name="channelId" rules={[rule('channelId')]}>
        <Select
          virtual={false}
          options={channelOptions}
          disabled={isSubmitting || !channels}
          placeholder="选择所属频道"
          labelRender={({ value, label }) => label ?? getChannelName(channels, Number(value))}
          notFoundContent="暂无可选频道"
        />
      </Form.Item>

      <Form.Item label="文章封面（选填）" name="coverUrl">
        <ArticleCoverUpload disabled={isSubmitting} onPendingChange={handleCoverPendingChange} />
      </Form.Item>

      <Form.Item label="正文" name="content" rules={[rule('content')]}>
        <ArticleMarkdownEditor disabled={isSubmitting} />
      </Form.Item>

      {/* 表单操作：提交时校验表单，取消时调用页面传入的回调 */}
      <Space>
        <Button
          type="primary"
          htmlType="submit"
          aria-label="提交"
          loading={isSubmitting}
          disabled={isSubmitting || !channels || coverPending}
        >
          提交
        </Button>
        {/* 保存期间也可通过取消按钮尝试离开 */}
        <Button aria-label="取消" disabled={false} onClick={onCancel}>
          取消
        </Button>
      </Space>
    </Form>
  );
}
