import { useEffect, useRef } from 'react';
import { MdEditor, type ExposeParam, type ToolbarNames } from 'md-editor-rt';
import 'md-editor-rt/lib/style.css';
import { useTheme } from '../../hooks/useTheme';
import { articleMarkdownOptions } from './articleMarkdown';

const toolbars: ToolbarNames[] = [
  'bold',
  'italic',
  'strikeThrough',
  'title',
  '-',
  'quote',
  'unorderedList',
  'orderedList',
  'task',
  '-',
  'codeRow',
  'code',
  'link',
  'image',
  'table',
  '-',
  'revoke',
  'next',
  '=',
  'pageFullscreen',
  'preview',
  'previewOnly',
];

interface ArticleMarkdownEditorProps {
  id?: string; // Form.Item 自动注入的字段 ID，用于标识和定位实际编辑区域
  value?: string; // Form.Item 自动注入的属性，表示父组件中 content 的当前值
  onChange?(value: string): void; // Form.Item 自动注入的回调函数，用于更新父组件中 content 的值
  disabled: boolean; // 是否禁止编辑
  'aria-describedby'?: string;
  'aria-invalid'?: 'true';
}

export default function ArticleMarkdownEditor({
  id,
  value = '',
  onChange,
  disabled,
  'aria-describedby': describedBy,
  'aria-invalid': invalid,
}: ArticleMarkdownEditorProps) {
  // 最终主题模式
  const { resolvedTheme } = useTheme();
  // 获取 MdEditor 暴露的操作接口，从而访问和操作 Markdown 编辑器
  const editor = useRef<ExposeParam>(null);

  // 为什么使用 useEffect？因为 MdEditor 内部的 DOM 元素需要在组件挂载后才能访问
  useEffect(() => {
    // 通过 MdEditor 暴露的接口，获取底层编辑器的实际输入 DOM 元素
    const input = editor.current?.getEditorView()?.contentDOM;
    if (!input) return;

    input.id = id ?? '';
    input.setAttribute('aria-label', '正文'); // 设置无障碍名称，让屏幕阅读器识别该字段为“正文”
    input.setAttribute('aria-required', 'true'); // 声明该字段为必填项
    input.setAttribute('aria-disabled', String(disabled)); // 声明该字段是否处于禁用状态
    input.setAttribute('aria-invalid', invalid ?? 'false'); // 声明该字段是否存在校验错误
    // 关联表单的辅助说明或校验错误信息
    if (describedBy) input.setAttribute('aria-describedby', describedBy);
    else input.removeAttribute('aria-describedby');
  }, [id, disabled, describedBy, invalid]);

  /* 渲染编辑器 */
  return (
    <MdEditor
      {...articleMarkdownOptions} // 展开并传入公共配置
      ref={editor} // 获取第三方编辑器实例
      value={value.replace(/\r\n?/g, '\n')} // 将父组件中的正文传递给编辑器
      onChange={disabled ? undefined : onChange} // 将修改后的正文通知父组件
      theme={resolvedTheme} // 设置编辑器主题
      disabled={disabled} // 控制禁用状态
      readOnly={disabled} // 控制只读状态
      toolbars={toolbars} // 设置工具栏按钮
      noUploadImg // 禁止正文图片上传
      noPrettier // 禁用 Prettier 格式化功能
      placeholder="在这里用 Markdown 编写正文…" // 正文为空时的提示文字
    />
  );
}
