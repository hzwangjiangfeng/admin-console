export class PreferenceStorage {
  static readonly theme = new PreferenceStorage('admin-console.theme');
  static readonly articleHiddenColumns = new PreferenceStorage(
    'admin-console.articles.hiddenColumns',
  );
  static readonly desktopCollapsed = new PreferenceStorage(
    'admin-console.sidebar.desktopCollapsed',
  );

  readonly key: string;

  private constructor(key: string) {
    this.key = key;
  }

  read(): string | null {
    try {
      return localStorage.getItem(this.key);
    } catch {
      return null;
    }
  }

  write(value: string) {
    try {
      localStorage.setItem(this.key, value);
    } catch {
      // 浏览器禁止存储时，本次选择仍由组件状态保存。
    }
  }
}
