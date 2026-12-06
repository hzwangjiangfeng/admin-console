import { createContext, use, useLayoutEffect, useState, useSyncExternalStore } from 'react';
import { PreferenceStorage } from '../lib/PreferenceStorage';

export type ThemeMode = 'system' | 'light' | 'dark';

/* 创建主题状态上下文 */
export const ThemeContext = createContext<ReturnType<typeof useThemePreference> | null>(null);

// 监听系统主题：系统主题为 dark 时，systemDark.matches 为 true，否则为 false
const systemDark = window.matchMedia('(prefers-color-scheme: dark)');
// 订阅系统主题媒体查询的结果变化
function subscribe(callback: () => void) {
  // 监听系统主题媒体查询的结果变化：当 systemDark.matches 的结果发生变化时，浏览器会自动执行 callback
  systemDark.addEventListener('change', callback);
  // 返回取消订阅函数：当组件卸载或需要重新订阅时，React 会调用该函数
  return () => systemDark.removeEventListener('change', callback);
}

/* 创建和管理主题状态 */
export function useThemePreference() {
  // 用户偏好主题模式：从 localStorage 中读取
  const [mode, setMode] = useState<ThemeMode>(() => {
    const saved = PreferenceStorage.theme.read();
    return saved === 'light' || saved === 'dark' ? saved : 'system';
  });
  // 是否为 dark 系统主题模式：通过 useSyncExternalStore 订阅系统主题媒体查询的结果变化
  const isSystemDark = useSyncExternalStore(subscribe, () => systemDark.matches);
  // 最终主题模式：如果用户偏好为 system，则根据系统主题模式决定最终主题模式，否则使用用户偏好
  const resolvedTheme = mode === 'system' ? (isSystemDark ? 'dark' : 'light') : mode;

  // 浏览器绘制前同步执行副作用
  useLayoutEffect(() => {
    // 将最终主题模式写入整个 HTML 文档的根元素（<html lang="zh-CN" data-theme="dark">），以便在 CSS 中使用
    document.documentElement.dataset.theme = resolvedTheme;
  }, [resolvedTheme]);

  // 切换主题模式，并保存用户偏好
  function selectMode(next: ThemeMode) {
    setMode(next);
    PreferenceStorage.theme.write(next);
  }

  return { mode, resolvedTheme, selectMode };
}

/* 读取共享的主题状态 */
export function useTheme() {
  const theme = use(ThemeContext);
  // 如果没有在 ThemeProvider 中使用 useTheme，则抛出错误
  if (!theme) throw new Error('useTheme requires ThemeProvider');
  return theme;
}
