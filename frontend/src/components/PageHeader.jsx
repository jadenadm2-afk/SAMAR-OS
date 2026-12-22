import { Typography } from 'antd';

export default function PageHeader({ title, subtitle, extra }) {
  return (
    <div className="page-header">
      <div>
        <h2>{title}</h2>
        {subtitle && <Typography.Text type="secondary">{subtitle}</Typography.Text>}
      </div>
      {extra}
    </div>
  );
}
