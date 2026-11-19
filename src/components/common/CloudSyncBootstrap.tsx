'use client';

import { useEffect, useState } from 'react';
import AuthModal, { type AuthModalMode } from './AuthModal';
import {
  getAllowRegister,
  getCurrentUser,
  getSyncStatus,
  startCloudSync,
  type SyncStatus,
  type SyncUser,
} from '@/utils/cloudSync';

function statusText(status: SyncStatus, user: SyncUser | null): string {
  if (status.state === 'logged-out' || !user) return '未登录 · 云同步';
  if (status.state === 'syncing') return '同步中…';
  if (status.state === 'error') return '同步失败（离线可用）';
  const time = new Date(status.at).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' });
  return `${user.username} · 已同步 ${time}`;
}

/** 挂在根布局：启动同步引擎 + 右下角账号/同步状态入口。未登录时不产生同步流量。 */
export default function CloudSyncBootstrap() {
  const [user, setUser] = useState<SyncUser | null>(null);
  const [status, setStatus] = useState<SyncStatus>({ state: 'logged-out' });
  const [modalOpen, setModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState<AuthModalMode>('login');
  const [allowRegister, setAllowRegister] = useState(true);

  useEffect(() => {
    const cleanup = startCloudSync((s) => {
      setStatus(s);
      setUser(getCurrentUser());
      setAllowRegister(getAllowRegister());
    });
    setUser(getCurrentUser());
    return cleanup;
  }, []);

  const openModal = (mode: AuthModalMode) => {
    setModalMode(mode);
    setModalOpen(true);
  };

  return (
    <>
      <button
        onClick={() => openModal(user ? 'account' : 'login')}
        className="fixed bottom-4 right-4 z-40 max-w-[70vw] truncate rounded-full bg-gray-900/85 px-4 py-2 text-xs text-white shadow-lg backdrop-blur hover:bg-gray-900"
        title={user ? '账号与云同步' : '登录云同步，多设备互通'}
      >
        {statusText(status, user)}
      </button>
      <AuthModal
        open={modalOpen}
        initialMode={modalMode}
        allowRegister={allowRegister}
        user={user}
        onClose={() => setModalOpen(false)}
        onAuthed={(u) => {
          setUser(u);
          setStatus(getSyncStatus());
        }}
        onLoggedOut={() => {
          setUser(null);
          setStatus({ state: 'logged-out' });
        }}
      />
    </>
  );
}
