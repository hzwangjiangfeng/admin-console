import { Alert, Form, Input, Modal } from 'antd';
import { validateChannelName } from '../../utils/channels';

interface ChannelFormModalProps {
  initialName?: string;
  error?: string;
  isSubmitting: boolean;
  onSubmit(name: string): Promise<void>;
  onCancel(): void;
}

export default function ChannelFormModal({
  initialName,
  error,
  isSubmitting,
  onSubmit,
  onCancel,
}: ChannelFormModalProps) {
  const [form] = Form.useForm<{ name: string }>();

  return (
    <Modal
      open
      title={initialName === undefined ? '新建频道' : '编辑频道'}
      okText="保存"
      cancelText="取消"
      confirmLoading={isSubmitting}
      okButtonProps={{ 'aria-label': '保存' }}
      cancelButtonProps={{ disabled: isSubmitting, 'aria-label': '取消' }}
      onOk={() => form.submit()}
      onCancel={onCancel}
    >
      <Form
        form={form}
        layout="vertical"
        initialValues={{ name: initialName ?? '' }}
        onFinish={({ name }) => void onSubmit(name.trim())}
        disabled={isSubmitting}
        requiredMark={false}
      >
        <Form.Item
          label="频道名称"
          name="name"
          rules={[
            {
              validator: async (_, value?: string) => {
                const message = validateChannelName(value ?? '');
                if (message) throw new Error(message);
              },
            },
          ]}
        >
          <Input placeholder="请输入频道名称" />
        </Form.Item>
      </Form>
      {error && <Alert type="error" title={error} />}
    </Modal>
  );
}
