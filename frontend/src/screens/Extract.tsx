import { useEffect, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { browserEngine } from '../engine/browserEngine'
import type { Engine, ExtractionResult, Progress } from '../engine/types'
import { newRecordId } from '../history/records'
import { useHistory } from '../history/useHistory'
import { ExtractResult } from './ExtractResult'

type Run =
  | { state: 'idle' }
  | { state: 'running'; progress: Progress | null }
  | { state: 'failed'; message: string }
  | { state: 'done'; result: ExtractionResult; fileName: string }

export function Extract({ engine = browserEngine }: { engine?: Engine }) {
  const { t, i18n } = useTranslation()
  const history = useHistory()
  const [file, setFile] = useState<File | null>(null)
  const [folderLabel, setFolderLabel] = useState('')
  const [language, setLanguage] = useState(i18n.resolvedLanguage === 'en' ? 'en' : 'es')
  const [speakers, setSpeakers] = useState(0)
  const [run, setRun] = useState<Run>({ state: 'idle' })
  // null while checking: the start button stays off until the engine proves it can run here.
  const [supported, setSupported] = useState<boolean | null>(null)
  useEffect(() => {
    let active = true
    void engine.isSupported().then((ok) => active && setSupported(ok))
    return () => {
      active = false
    }
  }, [engine])
  const running = run.state === 'running'

  async function start(e: FormEvent) {
    e.preventDefault()
    if (!file || supported !== true || running) return
    setRun({ state: 'running', progress: null })
    const base = {
      id: newRecordId(),
      fileName: file.name,
      folderLabel: folderLabel.trim(),
      language,
      createdAt: new Date().toISOString(),
      notes: '',
    }
    try {
      const result = await engine.run(file, { language, speakers }, (progress) => setRun({ state: 'running', progress }))
      setRun({ state: 'done', result, fileName: file.name })
      await history.add({ ...base, status: 'done', durationSeconds: Math.round(result.audioSeconds), speakers: result.speakers })
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err)
      setRun({ state: 'failed', message })
      await history.add({ ...base, status: 'failed', durationSeconds: null, speakers: null })
    }
  }

  const progressText = (p: Progress | null): string => {
    if (!p) return t('extract.stage.decode')
    return p.stage === 'download'
      ? t('extract.stage.download', { file: p.file, pct: Math.round(p.pct) })
      : t(`extract.stage.${p.stage}`)
  }

  return (
    <>
      <section className="panel">
        <h1>{t('extract.title')}</h1>
        {supported === false && (
          <p className="warn" role="alert">
            {t('extract.unsupported')}
          </p>
        )}
        <form onSubmit={(e) => void start(e)} className="fields">
          <label>
            <span>{t('extract.audioFile')}</span>
            <input type="file" accept="audio/*,video/*" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
          </label>
          <label>
            <span>{t('extract.folderLabel')}</span>
            <input value={folderLabel} aria-describedby="folder-hint" onChange={(e) => setFolderLabel(e.target.value)} />
          </label>
          <small id="folder-hint" className="muted">
            {t('extract.folderHint')}
          </small>
          <label>
            <span>{t('extract.language')}</span>
            <select value={language} onChange={(e) => setLanguage(e.target.value)}>
              <option value="es">{t('extract.languageEs')}</option>
              <option value="en">{t('extract.languageEn')}</option>
            </select>
          </label>
          <label>
            <span>{t('extract.speakers')}</span>
            <input type="number" min={0} max={12} value={speakers} onChange={(e) => setSpeakers(Math.max(0, Number(e.target.value) || 0))} />
          </label>
          <button type="submit" className="primary" disabled={!file || supported !== true || running}>
            {t('extract.start')}
          </button>
        </form>
        <p className="muted">{t('extract.firstRun')}</p>
        {run.state === 'running' && (
          <p role="status" aria-live="polite">
            {progressText(run.progress)}
          </p>
        )}
        {run.state === 'failed' && (
          <p className="warn" role="alert">
            {t('extract.failed', { message: run.message })}
          </p>
        )}
        {run.state === 'done' && <p className="muted">{t('extract.saved')}</p>}
      </section>
      {run.state === 'done' && <ExtractResult result={run.result} fileName={run.fileName} />}
    </>
  )
}
