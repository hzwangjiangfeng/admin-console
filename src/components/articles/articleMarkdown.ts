import DOMPurify from 'dompurify';
import hljs from 'highlight.js/lib/common';
import { config } from 'md-editor-rt';
import 'highlight.js/styles/github-dark.css';

config({
  editorExtensions: { highlight: { instance: hljs } },
  markdownItConfig: (markdown) => markdown.set({ html: false, breaks: true }),
});

export const articleMarkdownOptions = {
  noMermaid: true, // 禁用 Mermaid 图表渲染
  noKatex: true, // 禁用 LaTeX 数学公式渲染
  noEcharts: true, // 禁用 ECharts 图表渲染
  // 对 Markdown 生成的 HTML 进行安全过滤，防止 XSS 攻击
  sanitize: (html: string) =>
    DOMPurify.sanitize(html, { USE_PROFILES: { html: true }, FORBID_ATTR: ['style'] }),
};
