import { Result } from 'antd';
import { Link } from 'react-router';

export default function ForbiddenPage() {
  return (
    <Result
      status="403"
      title="403"
      subTitle="你没有权限访问此页面"
      extra={<Link to="/admin/articles">返回文章列表</Link>}
    />
  );
}
