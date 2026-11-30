import { useCallback, useEffect, useRef, useState } from 'react';
import { App, Modal } from 'antd';
import { useBlocker } from 'react-router';

// isSubmitting: 对应上游的 mutation.isPending，响应式的提交状态，用于控制 Modal 显示，避免正在提交时弹出放弃修改的确认框
export function useUnsavedChangesGuard(isSubmitting: boolean) {
  // 同步的保存状态（当前是否处于保存流程中），供导航拦截器立即读取
  // 而 isSubmitting 是响应式的，可能在导航发起后才更新，导致拦截器判断错误
  const savingRef = useRef(false);

  // 同步的脏状态，供导航拦截器立即读取
  const dirtyRef = useRef(false);
  // 响应式的脏状态，用于注册 beforeunload
  const [isDirty, setIsDirty] = useState(false);

  // 本次导航是否是在保存期间被拦截的
  const blockedWhileSaving = useRef(false);

  const { message } = App.useApp();

  function setDirty(dirty: boolean) {
    dirtyRef.current = dirty;
    setIsDirty(dirty);
  }

  function setSaving(saving: boolean) {
    savingRef.current = saving;
    // 不需要调用 setIsSubmitting，因为 TanStack Query 已经维护了响应式提交状态
  }

  // useBlocker 是专门用来拦截应用内部的路由导航的 Hook。true 表示阻止跳转，false 表示允许跳转
  // 触发场景：用户点击返回列表、侧边栏菜单，或触发应用内的浏览器前进、后退导航时
  const blocker = useBlocker(
    useCallback(() => {
      // 只有当表单没有未保存修改，且当前没有正在保存时，才直接允许导航
      if (!dirtyRef.current && !savingRef.current) return false;

      // 记录导航被拦截的原因
      blockedWhileSaving.current = savingRef.current;
      return true;
    }, []), // 只在首次渲染后执行，后续渲染中复用同一个回调函数，Ref 对象保持稳定，但 .current 的值可以随时修改，所以即使回调函数本身没有重新创建，也能读取最新的数据
  );

  useEffect(() => {
    if (blocker.state === 'blocked' && blockedWhileSaving.current) {
      blocker.reset();
      if (savingRef.current) {
        void message.info({ key: 'article-saving', content: '正在保存，请稍候' });
      }
    }
  }, [blocker, message]);

  // 当文章存在未保存的修改时，用户尝试应用外跳转，浏览器会弹出原生确认框，防止修改丢失
  useEffect(() => {
    // 如果文章没有修改，就直接结束本次 Effect，不需要阻止用户执行应用外跳转
    if (!isDirty) return;

    function handleBeforeUnload(event: BeforeUnloadEvent) {
      // 假设保存成功了，但旧的浏览器事件监听还没有来得及移除，这时通过 dirtyRef.current 进行二次判断，就能避免旧监听错误地触发提醒
      if (!dirtyRef.current) return;
      // 请求浏览器显示离开确认框，由用户决定是否离开
      event.preventDefault();
      // 兼容仍通过 returnValue 判断是否显示确认框的旧版浏览器
      event.returnValue = true;
    }
    // 注册 beforeunload 事件监听器：beforeunload 是浏览器提供的一种事件，在网页即将被卸载时（应用外跳转）触发
    window.addEventListener('beforeunload', handleBeforeUnload);
    // 移除 beforeunload 事件监听器
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [isDirty]);

  // 确认离开当前页面的弹窗
  const leaveDialog = (
    <Modal
      // 当导航被拦截，并且当前没有正在提交时，才显示确认弹窗
      // 为什么不使用 savingRef.current？因为单独修改 savingRef.current 不会通知 React 重新渲染 Modal
      // 碰巧这里 blocker.state 也会引起重新渲染，因此换成 savingRef.current 不一定马上出现 Bug，这样就会依赖其他状态碰巧触发渲染，不够可靠
      open={blocker.state === 'blocked' && !isSubmitting}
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

  return { setDirty, setSaving, leaveDialog };
}
