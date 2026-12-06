import type { ReactNode } from 'react';
import { ConfigProvider, theme } from 'antd';
import zhCN from 'antd/locale/zh_CN';
import { ThemeContext, useThemePreference } from '../hooks/useTheme';

export function ThemeProvider({ children }: { children: ReactNode }) {
  const preference = useThemePreference();
  return (
    <ThemeContext value={preference}>
      {/* 统一设置 Ant Design 主题和语言 */}
      <ConfigProvider
        locale={zhCN}
        theme={{
          algorithm:
            preference.resolvedTheme === 'dark' ? theme.darkAlgorithm : theme.defaultAlgorithm,
          token: {
            colorPrimary: '#2563eb',
            borderRadius: 8,
            fontFamily: 'Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
          },
        }}
      >
        {children}
      </ConfigProvider>
    </ThemeContext>
  );
}
