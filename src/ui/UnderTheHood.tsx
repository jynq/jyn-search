import { useT } from '../i18n';
import { EMBEDDING_MODEL } from '../search/model';
import type { Timings } from '../worker/protocol';
import { formatMs } from './format';
import type { ModelState } from './useSearch';

type Props = {
  timings: Timings | null;
  model: ModelState;
  vectorWeight: number;
  onWeightChange: (w: number) => void;
};

export function UnderTheHood({ timings, model, vectorWeight, onWeightChange }: Props) {
  const { t } = useT();
  const embed = timings?.embedMs;
  return (
    <section className="hood" aria-label={t('hood.title')}>
      <h2>{t('hood.title')}</h2>
      <dl className="timings">
        <div>
          <dt>{t('hood.embed')}</dt>
          <dd>{embed === 0 ? t('hood.cached') : embed == null ? t('hood.na') : formatMs(embed)}</dd>
        </div>
        <div>
          <dt>{t('hood.lexical')}</dt>
          <dd>{formatMs(timings?.lexicalMs ?? null)}</dd>
        </div>
        <div>
          <dt>{t('hood.vector')}</dt>
          <dd>{formatMs(timings?.vectorMs ?? null)}</dd>
        </div>
        <div>
          <dt>{t('hood.fusion')}</dt>
          <dd>{formatMs(timings?.fusionMs ?? null)}</dd>
        </div>
        <div className="total">
          <dt>{t('hood.total')}</dt>
          <dd>{formatMs(timings?.totalMs ?? null)}</dd>
        </div>
      </dl>
      <dl className="facts">
        <div>
          <dt>{t('hood.model')}</dt>
          <dd>
            <code>{EMBEDDING_MODEL.id.split('/')[1]}</code> ({EMBEDDING_MODEL.dtype}, {EMBEDDING_MODEL.dim}d)
          </dd>
        </div>
        <div>
          <dt>{t('hood.device')}</dt>
          <dd>{model.status === 'ready' ? model.device.toUpperCase() : t('hood.na')}</dd>
        </div>
      </dl>
      <label className="weight">
        <span>{t('hood.weight', { value: vectorWeight.toFixed(1) })}</span>
        <input type="range" min={0} max={1} step={0.1} value={vectorWeight} onChange={(e) => onWeightChange(Number(e.target.value))} />
        <small>{t('hood.weightHint')}</small>
      </label>
    </section>
  );
}
