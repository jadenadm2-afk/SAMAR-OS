import { useEffect } from 'react';
import { App, Button } from 'antd';
import { useTranslation } from 'react-i18next';
import { useRegisterSW } from 'virtual:pwa-register/react';

/** Prompts the user when a new version of the PWA is available. */
export default function PwaPrompt() {
  const { t } = useTranslation();
  const { notification } = App.useApp();
  const {
    needRefresh: [needRefresh],
    updateServiceWorker,
  } = useRegisterSW();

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

  return null;
}
