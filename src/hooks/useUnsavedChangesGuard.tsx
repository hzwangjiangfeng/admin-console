import { useCallback, useEffect, useRef, useState } from 'react';
import { App, Modal } from 'antd';
import { useBlocker } from 'react-router';

// isSubmitting: 对应上游的 mutation.isPending，响应式的提交状态，用于控制 Modal 显示，避免正在提交时弹出放弃修改的确认框
export function useUnsavedChangesGuard(isSubmitting: boolean) {
  // 同步的保存状态（当前是否处于保存流程中），供导航拦截器 navigate 读取
  // 为什么有 isSubmitting 还需要 savingRef？
  // 因为 savingRef 是同步的，能准确反映导航发起时的状态，而 isSubmitting 是响应式的，可能在导航发起后才更新，导致拦截器判断错误
  const savingRef = useRef(false);

  // 响应式的脏状态，用于注册 beforeunload
  const [isDirty, setIsDirty] = useState(false);
  // 同步的脏状态，供导航拦截器 navigate 读取
  const dirtyRef = useRef(false);

  // 导航发起时同步的保存状态，用于判断拦截原因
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

  // 拦截应用内部导航：useBlocker 接收一个判断函数，在 React Router 尝试导航时调用。true 表示拦截本次导航，false 表示允许本次导航
  const blocker = useBlocker(
    useCallback(() => {
      // 只有当表单没有未保存修改，并且当前没有正在保存时，才直接允许导航
      if (!dirtyRef.current && !savingRef.current) return false;

      // 记录导航被拦截的原因
      blockedWhileSaving.current = savingRef.current;
      return true;
    }, []),
  );

  useEffect(() => {
    if (blocker.state === 'blocked' && blockedWhileSaving.current) {
      blocker.reset();
      if (savingRef.current) {
        void message.info({ key: 'article-saving', content: '正在保存，请稍候' });
      }
    }
  }, [blocker, message]);

  useEffect(() => {
    if (!isDirty) return;

    function handleBeforeUnload(event: BeforeUnloadEvent) {
      if (!dirtyRef.current) return;
      event.preventDefault();
      event.returnValue = true;
    }

    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [isDirty]);

  const leaveDialog = (
    <Modal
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
