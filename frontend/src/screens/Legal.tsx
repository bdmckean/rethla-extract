import { useTranslation } from 'react-i18next'

// Draft copy for review (docs/first-deploy-plan.md, "Legal"). Not final legal text: the platform keeps the
// reviewed drafts in rethlasoft_labs; replace these strings when they are approved.

export function Privacy() {
  const { t } = useTranslation()
  return (
    <section className="panel prose">
      <h1>{t('legal.privacyTitle')}</h1>
      <p className="warn">{t('legal.draftNotice')}</p>
      {['privacyAudio', 'privacyModels', 'privacyLocal', 'privacyCloud', 'privacyRights'].map((k) => (
        <p key={k}>{t(`legal.${k}`)}</p>
      ))}
    </section>
  )
}

export function Terms() {
  const { t } = useTranslation()
  return (
    <section className="panel prose">
      <h1>{t('legal.termsTitle')}</h1>
      <p className="warn">{t('legal.draftNotice')}</p>
      <p>{t('legal.termsBody')}</p>
    </section>
  )
}
