import { useEffect, useRef, useState } from 'react';
import { App, Button, Card, Space, Typography } from 'antd';
import { CloseOutlined, DownloadOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import { useRegisterSW } from 'virtual:pwa-register/react';

const DISMISS_KEY = 'samar.pwaInstallDismissedAt';
const DISMISS_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

function isStandalone() {
  return (
    window.matchMedia?.('(display-mode: standalone)').matches ||
    window.navigator.standalone === true
  );
}

function isIosDevice() {
  return /iphone|ipad|ipod/i.test(window.navigator.userAgent || '');
}

function wasRecentlyDismissed() {
  try {
    const ts = Number(localStorage.getItem(DISMISS_KEY) || 0);
    return ts > 0 && Date.now() - ts < DISMISS_MS;
  } catch {
    return false;
  }
}

/**
 * 1) Prompts the user to install SAMAR OS as an app (with its icon) when first opened on any device.
 * 2) Prompts the user when a new version of the PWA is available.
 */
export default function PwaPrompt() {
  const { t } = useTranslation();
  const { notification, message } = App.useApp();
  const deferredRef = useRef(null);
  const [showInstall, setShowInstall] = useState(false);
  const [iosMode, setIosMode] = useState(false);
  const [installing, setInstalling] = useState(false);

  const {
    needRefresh: [needRefresh],
    updateServiceWorker,
  } = useRegisterSW();

  // New version update notification
  useEffect(() => {
    if (!needRefresh) return;
    notification.info({
      key: 'pwa-update',
      message: t('common.newVersion'),
      duration: 0,
      btn: (
        <Button type="primary" size="small" onClick={() => updateServiceWorker(true)}>
          {t('common.reload')}
        </Button>
      ),
    });
  }, [needRefresh, notification, t, updateServiceWorker]);

  // First-open install prompt (Android, Desktop Chrome/Edge, and iOS Safari)
  useEffect(() => {
    if (isStandalone() || wasRecentlyDismissed()) return undefined;

    if (isIosDevice()) {
      const timer = setTimeout(() => {
        setIosMode(true);
        setShowInstall(true);
      }, 800);
      return () => clearTimeout(timer);
    }

    const onBeforeInstall = (e) => {
      e.preventDefault();
      deferredRef.current = e;
      setIosMode(false);
      setShowInstall(true);
    };
    const onInstalled = () => {
      deferredRef.current = null;
      setShowInstall(false);
      message.success(t('common.installedSuccess'));
    };

    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, [message, t]);

  const dismiss = () => {
    try {
      localStorage.setItem(DISMISS_KEY, String(Date.now()));
    } catch {
      // ignore storage errors
    }
    setShowInstall(false);
  };

  const handleInstall = async () => {
    const evt = deferredRef.current;
    if (!evt) return;
    setInstalling(true);
    try {
      await evt.prompt();
      const choice = await evt.userChoice;
      if (choice?.outcome === 'accepted') {
        setShowInstall(false);
        deferredRef.current = null;
      }
    } finally {
      setInstalling(false);
    }
  };

  if (!showInstall) return null;

  return (
    <div
      style={{
        position: 'fixed',
        bottom: 16,
        insetInlineEnd: 16,
        insetInlineStart: 16,
        maxWidth: 420,
        marginInlineStart: 'auto',
        zIndex: 1200,
      }}
    >
      <Card
        size="small"
        styles={{ body: { padding: 14 } }}
        style={{
          borderRadius: 14,
          border: '1px solid #C8DEC4',
          boxShadow: '0 12px 32px rgba(30, 86, 49, 0.22)',
          background: '#FFFFFF',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12 }}>
          <img
            src="/pwa-192x192.png"
            alt="SAMAR OS"
            style={{
              width: 52,
              height: 52,
              borderRadius: 12,
              border: '1px solid #E8F1E4',
              background: '#F6F8F5',
              flexShrink: 0,
              objectFit: 'contain',
            }}
          />
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
              <Typography.Text strong style={{ fontSize: 15, color: '#1E5631' }}>
                {t('common.installTitle')}
              </Typography.Text>
              <Button type="text" size="small" icon={<CloseOutlined />} onClick={dismiss} aria-label={t('common.close')} />
            </div>
            <Typography.Paragraph type="secondary" style={{ margin: '4px 0 10px', fontSize: 13, lineHeight: 1.5 }}>
              {iosMode ? t('common.installIosHint') : t('common.installDesc')}
            </Typography.Paragraph>
            <Space size={8}>
              {!iosMode && (
                <Button type="primary" size="small" icon={<DownloadOutlined />} loading={installing} onClick={handleInstall}>
                  {t('common.installNow')}
                </Button>
              )}
              <Button size="small" onClick={dismiss}>
                {t('common.later')}
              </Button>
            </Space>
          </div>
        </div>
      </Card>
    </div>
  );
}
