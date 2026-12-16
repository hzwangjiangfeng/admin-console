import { Alert, App, Form, Input, Modal, Tag } from 'antd';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { updateNickname, type AuthUser } from '../../api/auth.api';
import { roleLabels } from '../../constants/permissions';
import { sessionOptions, signIn } from '../../lib/authSession';

export default function ProfileModal({ user, onClose }: { user: AuthUser; onClose: () => void }) {
  const client = useQueryClient();
  const { message } = App.useApp();

  // 创建表单并初始化数据
  const [form] = Form.useForm<{ nickname: string }>();
  // 实时监听表单中的昵称字段，从而动态控制保存按钮是否可用
  // 也可以使用 onValuesChange + setCanSave 替代
  const nickname = Form.useWatch('nickname', form)?.trim() ?? '';
  // 判断昵称是否满足保存条件
  const canSave = nickname !== '' && nickname !== user.nickname.trim();
  const save = useMutation({
    mutationFn: updateNickname,
    onMutate: () => client.getQueryData(sessionOptions.queryKey),
    onSuccess: (updated, _nickname, previousSession) => {
      if (client.getQueryData(sessionOptions.queryKey) !== previousSession) return;
      signIn(client, updated);
      void client.invalidateQueries({ queryKey: ['users', 'list'] });
      onClose();
      void message.success('个人信息已保存');
    },
  });

  return (
    <Modal
      open
      title="个人信息"
      width={400}
      okText="保存"
      okButtonProps={{
        form: 'profile',
        htmlType: 'submit',
        'aria-label': '保存',
        disabled: !canSave,
      }}
      confirmLoading={save.isPending}
      cancelButtonProps={{ disabled: save.isPending }}
      onCancel={() => {
        if (!save.isPending) onClose();
      }}
    >
      <Form
        form={form}
        name="profile"
        layout="horizontal"
        labelCol={{ flex: '72px', style: { textAlign: 'right', padding: 0 } }}
        wrapperCol={{ flex: 1 }}
        colon={false}
        requiredMark={false}
        disabled={save.isPending}
        initialValues={{ nickname: user.nickname }}
        onFinish={() => {
          if (canSave) save.mutate(nickname);
        }}
      >
        <Form.Item label="用户名">
          <span>{user.username}</span>
        </Form.Item>
        <Form.Item
          name="nickname"
          label="昵称"
          rules={[{ required: true, whitespace: true, message: '请输入昵称' }]}
        >
          <Input autoComplete="nickname" />
        </Form.Item>
        <Form.Item label="角色">
          <Tag>{roleLabels[user.role]}</Tag>
        </Form.Item>
        {save.error && <Alert showIcon type="error" title={save.error.message} />}
      </Form>
    </Modal>
  );
}
