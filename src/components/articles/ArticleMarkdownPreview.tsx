import { MdPreview } from 'md-editor-rt';
import 'md-editor-rt/lib/preview.css';
import { useTheme } from '../../hooks/useTheme';
import { articleMarkdownOptions } from './articleMarkdown';

export default function ArticleMarkdownPreview({
  content,
  className,
}: {
  content: string;
  className?: string;
}) {
  const { resolvedTheme } = useTheme();

  return (
    <article className={className}>
      <MdPreview {...articleMarkdownOptions} value={content} theme={resolvedTheme} />
    </article>
  );
}
