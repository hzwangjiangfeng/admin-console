import { useCallback, useEffect, useRef, useState } from 'react';
import { Modal } from 'antd';
import { useBlocker } from 'react-router';

export function useUnsavedChangesGuard() {
  // 同步的脏状态：供站内导航拦截器立即读取
  const dirtyRef = useRef(false);
  // 响应式的脏状态：用于注册由站外跳转触发的 beforeunload 事件
  const [isDirty, setIsDirty] = useState(false);

  function setDirty(dirty: boolean) {
    dirtyRef.current = dirty;
    setIsDirty(dirty);
  }

  // 站内导航拦截器：当文章存在未保存的修改时，用户尝试应用内跳转，弹出自定义确认框，防止修改丢失
  const blocker = useBlocker(useCallback(() => dirtyRef.current, []));

  // 当文章存在未保存的修改时，用户尝试站外跳转，浏览器会弹出原生确认框，防止修改丢失
  useEffect(() => {
    // 如果文章没有修改，就不需要阻止用户执行站外跳转
    if (!isDirty) return;

    function handleBeforeUnload(event: BeforeUnloadEvent) {
      // 假设保存成功了，但旧的浏览器事件监听还没有来得及移除，这时通过 dirtyRef.current 进行二次判断，就能避免旧监听错误地触发提醒
      if (!dirtyRef.current) return;
      // 请求浏览器显示离开确认框，由用户决定是否离开
      event.preventDefault();
      // 兼容仍通过 returnValue 判断是否显示确认框的旧版浏览器
      event.returnValue = true;
    }
    // 注册 beforeunload 事件监听器：beforeunload 是浏览器提供的一种事件，在网页即将被卸载时（站外跳转）触发
    window.addEventListener('beforeunload', handleBeforeUnload);
    // 移除 beforeunload 事件监听器
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [isDirty]);

  // 确认离开当前页面的弹窗
  const leaveDialog = (
    <Modal
      // 当导航拦截器阻止了用户离开当前页面，且文章存在未保存的修改时，显示确认离开弹窗
      // 为什么不使用 dirtyRef.current？因为单独修改 dirtyRef.current 不会通知 React 重新渲染 Modal
      // 碰巧这里 blocker.state 也会引起重新渲染，因此换成 dirtyRef.current 不一定马上出现 Bug，这样就会依赖其他状态碰巧触发渲染，不够可靠
      open={blocker.state === 'blocked' && isDirty}
      title="存在未保存的修改"
      okText="放弃修改并离开"
      cancelText="继续编辑"
      okButtonProps={{ danger: true }}
      mask={{ closable: false }}
      onOk={blocker.proceed}
      onCancel={blocker.reset}
    >
      离开当前页面后，尚未保存的修改将丢失。
    </Modal>
  );

  return { setDirty, leaveDialog };
}
