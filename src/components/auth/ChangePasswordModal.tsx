import { Alert, App, Form, Input, Modal } from 'antd';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { changePassword, type ChangePasswordInput } from '../../api/auth.api';
import { endSession, sessionOptions } from '../../lib/authSession';
import { isDemo } from '../../mocks/authDemo';

type Fields = ChangePasswordInput & { confirmPassword: string };

export default function ChangePasswordModal({ onClose }: { onClose: () => void }) {
  const client = useQueryClient();
  const { message } = App.useApp();

  const save = useMutation({
    mutationFn: changePassword,
    retry: false,
    gcTime: 0,
    onMutate: () => client.getQueryData(sessionOptions.queryKey),
    onSuccess: (_data, _input, previousSession) => {
      if (client.getQueryData(sessionOptions.queryKey) !== previousSession) return;
      endSession(client, 'signed-out');
      void message.success('密码已修改，请使用新密码重新登录');
    },
  });

  return (
    <Modal
      open
      title="修改密码"
      width={420}
      okText="确认修改"
      okButtonProps={{ form: 'change-password', htmlType: 'submit' }}
      confirmLoading={save.isPending}
      cancelButtonProps={{ disabled: save.isPending }}
      onCancel={() => {
        if (!save.isPending) onClose();
      }}
    >
      <Form<Fields>
        name="change-password"
        layout="vertical"
        disabled={save.isPending}
        onFinish={({ currentPassword, newPassword }) =>
          save.mutate({ currentPassword, newPassword })
        }
      >
        <Form.Item
          name="currentPassword"
          label="原密码"
          rules={[{ required: true, message: '请输入原密码' }]}
        >
          <Input.Password autoComplete="current-password" />
        </Form.Item>
        <Form.Item
          name="newPassword"
          label="新密码"
          dependencies={['currentPassword']}
          rules={[
            { required: true, whitespace: true, message: '请输入新密码' },
            ({ getFieldValue }) => ({
              async validator(_, value) {
                if (value && value === getFieldValue('currentPassword'))
                  throw new Error('新密码不能与原密码相同');
              },
            }),
          ]}
          extra={isDemo ? '仅用于本地演示，请勿使用真实密码。' : undefined}
        >
          <Input.Password autoComplete="new-password" />
        </Form.Item>
        <Form.Item
          name="confirmPassword"
          label="确认新密码"
          dependencies={['newPassword']}
          rules={[
            { required: true, message: '请再次输入新密码' },
            ({ getFieldValue }) => ({
              async validator(_, value) {
                if (value && value !== getFieldValue('newPassword'))
                  throw new Error('两次输入的新密码不一致');
              },
            }),
          ]}
        >
          <Input.Password autoComplete="new-password" />
        </Form.Item>
        <p>修改密码后将退出登录，请先保存当前正在编辑的内容。</p>
        {save.error && <Alert showIcon type="error" title={save.error.message} />}
      </Form>
    </Modal>
  );
}
