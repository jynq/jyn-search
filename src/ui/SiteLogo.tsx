import { useT } from '../i18n';

export function SiteLogo() {
  const { t } = useT();
  return (
    <a className="site-logo" href="https://jyn.com.pl/" aria-label={t('app.home')}>
      <span>&lt;</span>JYN<span>/&gt;</span>
    </a>
  );
}
