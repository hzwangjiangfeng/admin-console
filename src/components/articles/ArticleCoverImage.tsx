import { useState } from 'react';
import { Image } from 'antd';
import styles from './ArticleCover.module.css';

export default function ArticleCoverImage({
  src,
  alt = '文章封面',
  thumbnail = false,
}: {
  src: string;
  alt?: string;
  thumbnail?: boolean;
}) {
  const [failedSource, setFailedSource] = useState<string>();

  return (
    <div className={thumbnail ? styles.thumbnail : styles.image}>
      {failedSource === src ? (
        <span className={styles.placeholder}>封面加载失败</span>
      ) : (
        <Image src={src} alt={alt} onError={() => setFailedSource(src)} />
      )}
    </div>
  );
}
