import { Component } from 'react';
import { Result, Button } from 'antd';

export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    console.error('UI error', error, info);
  }

  render() {
    if (this.state.error) {
      return (
        <Result
          status="error"
          title="حدث خطأ غير متوقع / Unexpected error"
          subTitle={String(this.state.error.message || '')}
          extra={<Button type="primary" onClick={() => window.location.reload()}>Reload</Button>}
        />
      );
    }
    return this.props.children;
  }
}
