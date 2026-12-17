import { useState } from 'react';
import { App, Button, Form, Input, Modal, Space } from 'antd';
import { useArticleActionMutation } from '../../hooks/articles/useArticleMutations';
import { usePermission } from '../../hooks/usePermission';
import type { Article } from '../../types/articles';

export default function ArticleReviewActions({ article }: { article: Article }) {
  const { can } = usePermission();
  const { message } = App.useApp();
  const mutation = useArticleActionMutation();
  const [form] = Form.useForm<{ comment: string }>();

  // 审批弹窗
  const [decision, setDecision] = useState<{
    action: 'approve' | 'reject';
    reviewRound: number;
  } | null>(null);

  // 打开弹窗并传入审批决定
  function open(action: 'approve' | 'reject') {
    setDecision({ action, reviewRound: article.reviewRound });
  }
  // 是否为驳回
  const rejecting = decision?.action === 'reject';
  // 确认弹窗
  function confirm({ comment }: { comment?: string }) {
    if (!decision) return;
    mutation.mutate(
      { id: article.id, ...decision, comment: comment?.trim() ?? '' },
      {
        onSuccess: () => {
          setDecision(null);
          void message.success(rejecting ? '已驳回文章' : '审核通过，文章已发布');
        },
        onError: (error) => {
          if (error.status === 409) setDecision(null);
          void message.error(error.message);
        },
      },
    );
  }

  return (
    <>
      <Space wrap style={{ marginTop: 24 }}>
        {can('article:approve') && (
          <Button type="primary" onClick={() => open('approve')}>
            审核通过
          </Button>
        )}
        {can('article:reject') && (
          <Button danger onClick={() => open('reject')}>
            审核驳回
          </Button>
        )}
      </Space>
      <Modal
        open={!!decision} // 只要 decision 不为 null，弹窗就会打开
        destroyOnHidden
        title={rejecting ? '驳回文章' : '通过并发布文章'}
        okText={rejecting ? '确认驳回' : '确认通过'}
        okButtonProps={{ danger: rejecting }}
        confirmLoading={mutation.isPending}
        onOk={() => form.submit()}
        onCancel={() => {
          if (!mutation.isPending) setDecision(null);
        }}
      >
        <p>
          《{article.title}》 · 第 {decision?.reviewRound} 轮审核
        </p>
        <Form
          form={form}
          layout="vertical"
          preserve={false}
          onFinish={confirm}
          disabled={mutation.isPending}
        >
          <Form.Item
            name="comment"
            label={rejecting ? '驳回原因' : '审核意见（选填）'}
            rules={
              rejecting ? [{ required: true, whitespace: true, message: '请填写驳回原因' }] : []
            }
          >
            <Input.TextArea
              rows={4}
              placeholder={rejecting ? '说明需要修改的内容' : '填写审核意见'}
            />
          </Form.Item>
        </Form>
      </Modal>
    </>
  );
}
