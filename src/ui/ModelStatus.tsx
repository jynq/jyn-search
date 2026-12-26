import { useT } from '../i18n';
import type { ModelState } from './useSearch';

export function ModelStatus({ model, onLoad }: { model: ModelState; onLoad: () => void }) {
  const { t } = useT();
  if (model.status === 'idle') {
    return (
      <div className="model-status consent">
        <span>{t('model.consent')}</span>
        <button type="button" className="btn" onClick={onLoad}>
          {t('model.download')}
        </button>
      </div>
    );
  }
  if (model.status === 'ready') {
    return (
      <p className="model-status ready" role="status">
        {t('model.ready', { device: model.device.toUpperCase(), seconds: (model.loadMs / 1000).toFixed(1) })}
      </p>
    );
  }
  if (model.status === 'error') {
    return (
      <div className="model-status error" role="alert">
        <span>{t('model.error', { message: model.message })}</span>
        <button type="button" className="btn" onClick={onLoad}>
          {t('model.retry')}
        </button>
      </div>
    );
  }
  if (model.status === 'downloading' && model.totalBytes > 0) {
    const mb = (b: number) => (b / 1024 / 1024).toFixed(0);
    const done = model.loadedBytes >= model.totalBytes;
    return (
      <div className="model-status loading" role="status">
        <span>{done ? t('model.preparing') : t('model.downloading', { loaded: mb(model.loadedBytes), total: mb(model.totalBytes) })}</span>
        <progress max={model.totalBytes} value={model.loadedBytes} />
      </div>
    );
  }
  return (
    <p className="model-status loading" role="status">
      {t(model.status === 'vectors' ? 'model.loadingVectors' : 'model.starting')}
    </p>
  );
}
