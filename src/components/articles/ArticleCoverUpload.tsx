import { useCallback, useContext, useEffect, useRef, useState } from 'react';
import { QueryClientContext } from '@tanstack/react-query';
import { Alert, Button, Flex, Typography, Upload } from 'antd';
import type { UploadFile, UploadProps, UploadRef } from 'antd';
import type { RcFile } from 'antd/es/upload';
import { isRecord } from '../../api/request';
import { captureSessionExpiry, sessionOptions } from '../../lib/authSession';
import { coverAccept, getCoverFileError, isCoverUrl } from '../../utils/articles/cover';
import ArticleCoverImage from './ArticleCoverImage';
import styles from './ArticleCover.module.css';

interface ArticleCoverUploadProps {
  id?: string; // Form.Item 自动注入的字段 ID，用于标识和定位上传空间
  value?: string | null; // Form.Item 自动注入的属性，表示父组件中 coverUrl 的当前值
  onChange?(value: string | null): void; // Form.Item 自动注入的回调函数，用于更新父组件中 coverUrl 的值
  onPendingChange(pending: boolean): void; // 回调函数，通知父组件是否存在待处理的上传任务
  disabled: boolean; // 是否禁用上传操作（创建或编辑期间会禁用）
}

export default function ArticleCoverUpload({
  id,
  value,
  onChange,
  onPendingChange,
  disabled,
}: ArticleCoverUploadProps) {
  const client = useContext(QueryClientContext);
  // 当前上传的文件对象，包含文件状态、进度、响应等信息
  const [file, setFile] = useState<UploadFile<unknown>>();
  // 当前上传文件的校验错误信息（如果有的话），用于在上传列表下方显示错误提示
  const [validationError, setValidationError] = useState<string>();
  // 上传控件 Upload.Dragger 的引用，用于访问其内部方法和属性
  const uploadRef = useRef<UploadRef<unknown>>(null);
  // 当前正在上传的文件对象及其本地临时预览 URL，用于在上传过程中显示预览图像
  const active = useRef<{ file: RcFile; previewUrl: string } | null>(null);

  /* 清空 active.current 并释放本地临时预览地址 */
  // useCallback 用于保持 releasePreview 的函数引用稳定，避免普通重新渲染导致这个 Effect 不必要地重新执行清理
  const releasePreview = useCallback(() => {
    const upload = active.current;
    active.current = null;
    if (!upload) return;
    URL.revokeObjectURL(upload.previewUrl);
    return upload.file;
  }, []);
  // 组件卸载时，清空 active.current 并释放本地临时预览地址
  useEffect(() => {
    return () => {
      releasePreview();
    };
  }, [releasePreview]);

  /* 上传之前执行的回调：文件校验、旧任务清理和新任务初始化 */
  const beforeUpload: NonNullable<UploadProps<unknown>['beforeUpload']> = (nextFile, files) => {
    // 如果选择的文件不是当前正在管理的文件，则忽略该文件，避免重复处理
    if (nextFile !== files[0]) return Upload.LIST_IGNORE;
    // 校验文件类型和大小，返回错误信息或忽略该文件
    const error = files.length === 1 ? getCoverFileError(nextFile) : '一次只能选择一张封面图片';
    // 设置校验错误信息，用于在上传列表下方显示错误提示
    setValidationError(error);
    // 如果有错误，则忽略该文件
    if (error) return Upload.LIST_IGNORE;

    // 清空 active.current 并释放本地临时预览地址，并获取旧文件对象
    const previousFile = releasePreview();
    // 如果存在旧的上传任务，则取消其上传请求
    if (previousFile) uploadRef.current?.upload?.abort(previousFile);

    // 记录新的上传文件，并生成本地临时预览地址
    active.current = { file: nextFile, previewUrl: URL.createObjectURL(nextFile) };
    // 通知父组件存在待处理的上传任务
    onPendingChange(true);
    // 允许上传该文件
    return true;
  };

  /* 上传开始之后，状态变化（状态/进度）时执行的回调 */
  const handleUploadChange: NonNullable<UploadProps<unknown>['onChange']> = ({
    file: nextFile,
  }) => {
    const upload = active.current;
    // 已移除：没有活动上传任务，或被移除的文件属于当前上传任务时，才执行清理，防止旧文件的移除事件误清理新上传任务
    if (nextFile.status === 'removed') {
      if (!upload || upload.file.uid === nextFile.uid) clearPendingFile();
      return;
    }
    // 如果当前没有活动上传任务，或本次事件不属于当前上传任务，则忽略该事件，避免旧上传回调影响当前任务
    if (upload?.file.uid !== nextFile.uid) return;

    // 上传中：更新文件状态、上传进度和本地临时预览地址
    if (nextFile.status === 'uploading') {
      setFile({ ...nextFile, thumbUrl: upload.previewUrl });
      return;
    }

    // 清空 active.current 并释放本地临时预览地址
    releasePreview();
    // 校验上传接口返回的数据是否为对象
    const response = isRecord(nextFile.response) ? nextFile.response : undefined;

    // 上传成功
    if (nextFile.status === 'done' && isCoverUrl(response?.url)) {
      onChange?.(response.url); // 将封面 URL 写入文章表单
      setFile(undefined); // 清空上传文件状态及上传列表
      onPendingChange(false); // 通知父组件上传任务已结束
      return;
    }

    // 上传失败
    // 生成错误信息：响应格式异常、服务端错误信息或默认错误信息
    const message =
      nextFile.status === 'done'
        ? '接口响应格式异常，请检查 API 地址、Mock 或后端配置'
        : typeof response?.message === 'string'
          ? response.message
          : '封面上传失败，请稍后重试';
    // 将文件统一设置为失败状态，保留原始文件供重试，并通过 response 保存错误提示信息
    setFile({ ...nextFile, status: 'error', response: message });
  };

  /* 失败重试 */
  function retryUpload(failedFile: UploadFile<unknown>) {
    // 获取 Ant Design 内部的原生文件输入控件
    const input =
      uploadRef.current?.nativeElement?.querySelector<HTMLInputElement>('input[type="file"]');
    // 检查输入控件和原始文件是否存在
    if (!input || !failedFile.originFileObj) return;

    // 构造 FileList，并添加上传失败的原始文件
    const transfer = new DataTransfer();
    transfer.items.add(failedFile.originFileObj);
    // 将原始文件放回文件输入控件
    input.files = transfer.files;
    // 手动触发 change 事件，重新启动 Ant Design 上传流程
    input.dispatchEvent(new Event('change', { bubbles: true }));
  }

  // 清理待处理的上传任务，恢复上传组件的初始状态
  function clearPendingFile() {
    releasePreview(); // 释放本地预览资源
    setFile(undefined); // 清空上传列表
    setValidationError(undefined); // 清除文件校验错误
    onPendingChange(false); // 通知父组件不存在待处理上传任务
  }

  // 判断当前是否正在上传图片
  const uploading = file?.status === 'uploading';
  // 上传中展示新图片的本地预览地址，否则展示表单中的封面
  const displayUrl = uploading ? file.thumbUrl : value;
  // 自定义上传列表中“移除文件”按钮的提示文本
  const removeFileLabel = uploading ? '取消上传' : value ? '保留当前封面' : '放弃本次上传';

  /* 渲染组件数据 */
  return (
    <Flex vertical gap="small">
      {displayUrl && (
        <ArticleCoverImage src={displayUrl} alt={uploading ? '待上传封面' : '文章封面'} />
      )}
      {/* 支持拖拽上传的组件 */}
      <Upload.Dragger
        className={styles.upload}
        ref={uploadRef} // 上传控件的引用，用于访问其内部方法和属性
        id={id} // Form.Item 自动注入的字段 ID
        action="/api/admin/uploads/images" // 上传接口地址
        name="file" // 上传文件在 HTTP 请求体中的字段名称
        aria-label={value ? '更换封面' : '选择封面'}
        accept={{ format: coverAccept, filter: 'native' }} // 只允许选择指定格式的图片
        multiple // 允许一次选择多个文件
        disabled={disabled}
        maxCount={1} // 上传列表最多保留一个文件
        fileList={file ? [file] : []} // 文件上传列表：有文件则显示该文件，否则清空该列表
        locale={{ removeFile: removeFileLabel }} // 自定义上传列表中“移除文件”按钮的提示文本
        progress={{ 'aria-label': '封面上传进度' }}
        // 自定义上传列表的显示内容
        showUploadList={{
          // 显示移除按钮：当前组件没有被禁用 && 当前列表项的 UID 与正在管理的文件 UID 一致
          showRemoveIcon: (item) => !disabled && item.uid === file?.uid,
          // 在上传失败时，额外展示错误信息和重新上传按钮
          extra: (item: UploadFile<unknown>) =>
            item.uid === file?.uid &&
            item.status === 'error' &&
            typeof item.response === 'string' && (
              <>
                <Typography.Text type="danger" role="alert">
                  {item.response}
                </Typography.Text>
                <Button
                  type="link"
                  size="small"
                  disabled={disabled}
                  onClick={() => retryUpload(item)}
                >
                  重新上传
                </Button>
              </>
            ),
        }}
        beforeUpload={beforeUpload} // 上传之前执行的回调
        customRequest={(options, { defaultRequest }) => {
          const expire = client && captureSessionExpiry(client);
          return defaultRequest({
            ...options,
            onError: (error, body) => {
              if ('status' in error && error.status === 401) expire?.();
              if ('status' in error && error.status === 403)
                void client?.invalidateQueries({ queryKey: sessionOptions.queryKey });
              options.onError?.(error, body);
            },
          });
        }}
        onChange={handleUploadChange} // 上传开始之后，状态变化（状态/进度）时执行的回调
      >
        <span>{value ? '点击更换封面，或拖拽图片到这里' : '点击选择封面，或拖拽图片到这里'}</span>
        <Typography.Text type="secondary" className={styles.uploadHint}>
          支持 JPG、PNG、WebP，大小不超过 5 MB
        </Typography.Text>
      </Upload.Dragger>

      {validationError && <Alert type="error" title={validationError} showIcon />}
      {value && !uploading && (
        <Flex>
          <Button
            danger
            disabled={disabled}
            onClick={() => {
              onChange?.(null); // 将文章表单的 coverUrl 设置为 null
              clearPendingFile();
            }}
          >
            移除封面
          </Button>
        </Flex>
      )}
    </Flex>
  );
}
