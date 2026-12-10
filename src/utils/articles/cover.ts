const coverTypes = ['image/jpeg', 'image/png', 'image/webp'];
const coverSizeLimit = 5 * 1024 * 1024;

export const coverAccept = coverTypes.join(',');

export function getCoverFileError(file: Blob) {
  if (!coverTypes.includes(file.type)) return '仅支持 JPG、PNG、WebP 图片';
  if (file.size === 0) return '请选择非空图片';
  if (file.size > coverSizeLimit) return '图片大小不能超过 5 MB';
}

export function isCoverUrl(value: unknown): value is string {
  if (typeof value !== 'string' || /[\s\\]/.test(value)) return false;
  if (value.startsWith('/') && !value.startsWith('//')) return true;
  return /^https?:\/\//i.test(value) && URL.canParse(value);
}
