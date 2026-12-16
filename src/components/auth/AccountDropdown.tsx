import { useState } from 'react';
import { DownOutlined, LockOutlined, LogoutOutlined, UserOutlined } from '@ant-design/icons';
import { App, Avatar, Button, Dropdown } from 'antd';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { logout, type AuthUser } from '../../api/auth.api';
import { roleLabels } from '../../constants/permissions';
import { endSession, sessionOptions } from '../../lib/authSession';
import ChangePasswordModal from './ChangePasswordModal';
import ProfileModal from './ProfileModal';
import styles from './auth.module.css';

export default function AccountDropdown({ user }: { user: AuthUser }) {
  const { message } = App.useApp();
  const client = useQueryClient();

  // profile 弹窗和 password 弹窗
  const [profileOpen, setProfileOpen] = useState(false);
  const [passwordOpen, setPasswordOpen] = useState(false);

  // 退出登录
  const signOut = useMutation({
    mutationFn: logout,
    onMutate: () => client.getQueryData(sessionOptions.queryKey),
    onSuccess: (_data, _input, previousSession) => {
      if (client.getQueryData(sessionOptions.queryKey) === previousSession) {
        endSession(client, 'signed-out');
      }
    },
    onError: (error) => void message.error(error.message),
    retry: false,
  });

  return (
    <>
      <Dropdown
        trigger={['click']}
        placement="bottomRight"
        disabled={signOut.isPending}
        styles={{
          menu: { width: 196 },
          item: { paddingBlock: 8 },
          itemIcon: { fontSize: 16, marginInlineEnd: 10 },
        }}
        menu={{
          items: [
            {
              type: 'group',
              label: (
                <div className={styles.identity}>
                  <strong title={user.nickname}>{user.nickname}</strong>
                  <span title={user.username}>
                    {user.username} · {roleLabels[user.role]}
                  </span>
                </div>
              ),
              children: [
                { type: 'divider' },
                { key: 'profile', icon: <UserOutlined aria-hidden />, label: '个人信息' },
                { key: 'password', icon: <LockOutlined aria-hidden />, label: '修改密码' },
                { type: 'divider' },
                {
                  key: 'logout',
                  icon: <LogoutOutlined aria-hidden />,
                  label: '退出登录',
                  danger: true,
                },
              ],
            },
          ],
          onClick: ({ key }) => {
            if (key === 'logout') signOut.mutate();
            if (key === 'profile') setProfileOpen(true);
            if (key === 'password') setPasswordOpen(true);
          },
        }}
      >
        <Button
          type="text"
          aria-label={'账号菜单，' + user.nickname}
          loading={signOut.isPending}
          icon={<Avatar size={28} className={styles.avatar} icon={<UserOutlined aria-hidden />} />}
        >
          <span className={styles.nickname} title={user.nickname}>
            {user.nickname}
          </span>
          <DownOutlined aria-hidden />
        </Button>
      </Dropdown>
      {profileOpen && <ProfileModal user={user} onClose={() => setProfileOpen(false)} />}
      {passwordOpen && <ChangePasswordModal onClose={() => setPasswordOpen(false)} />}
    </>
  );
}
