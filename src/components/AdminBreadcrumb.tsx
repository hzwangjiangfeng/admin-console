import type { Permission } from '../constants/permissions';
import { Breadcrumb, type BreadcrumbProps } from 'antd';
import { Link, useLocation, useMatches } from 'react-router';
import { getArticleListReturnTo } from '../utils/articles/navigation';

export interface AdminBreadcrumbHandle {
  permission: Permission; // 当前路由所需的访问权限，限制为系统已定义的权限标识
  breadcrumb: string | ((search: URLSearchParams) => string); // 支持字符串或一个动态生成字符串的函数
  section?: 'articles'; // 可选属性，限制该属性只能是 'articles' 字符串
}

export default function AdminBreadcrumb({ className }: { className?: string }) {
  // search 当前 URL 查询字符串（判断当前是新增还是复制），state 跳转到当前页面时携带的额外数据（判断之前是从哪个列表地址进入的）
  const { search, state } = useLocation();
  // 获取当前 URL 匹配到的所有路由信息（从根路由到最深层路由）
  const matches = useMatches();
  // 获取最后一个匹配项
  const lastMatch = matches.at(-1);
  // 获取这个匹配项的 handle
  const handle = lastMatch?.handle as AdminBreadcrumbHandle | undefined;

  // 生成面包屑数组的第一级
  const items: NonNullable<BreadcrumbProps['items']> = [{ title: '工作空间' }];
  // 判断是否生成第二级
  if (handle?.section === 'articles') {
    items.push({ title: <Link to={getArticleListReturnTo(state)}>文章管理</Link> });
  }
  // 生成当前这级
  if (handle) {
    const { breadcrumb } = handle;
    // 因为 breadcrumb 可能是字符串，也可能是函数，所以使用 typeof 判断类型
    const title =
      typeof breadcrumb === 'function' ? breadcrumb(new URLSearchParams(search)) : breadcrumb;
    items.push({ title: <span aria-current="page">{title}</span> });
  }

  // 传递给 Ant Design 的 Breadcrumb 组件
  return <Breadcrumb aria-label="面包屑导航" className={className} items={items} />;
}
