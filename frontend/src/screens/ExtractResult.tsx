import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { clock, speakerName, toJson, toSrt, toText, type SpeakerNames } from '../engine/format'
import type { ExtractionResult } from '../engine/types'

function download(fileName: string, content: string, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type }))
  const a = document.createElement('a')
  a.href = url
  a.download = fileName
  a.click()
  URL.revokeObjectURL(url)
}

/** The finished transcript: rename speakers, download as text, SRT or JSON. Everything stays in memory. */
export function ExtractResult({ result, fileName }: { result: ExtractionResult; fileName: string }) {
  const { t } = useTranslation()
  const [names, setNames] = useState<SpeakerNames>({})
  const speakers = useMemo(() => [...new Set(result.turns.map((turn) => turn.speaker))].sort((a, b) => a - b), [result])
  const base = fileName.replace(/\.[^.]+$/, '') || 'transcript'

  return (
    <section className="panel" aria-labelledby="result-title">
      <h2 id="result-title">{t('extract.resultTitle')}</h2>
      <p className="muted">
        {t('extract.summary', {
          speakers: result.speakers,
          minutes: Math.round(result.audioSeconds / 60),
          elapsed: Math.round(result.elapsedSeconds),
        })}
      </p>
      <div className="fields">
        {speakers.map((s) => (
          <label key={s}>
            <span>{t('extract.speakerName', { n: s + 1 })}</span>
            <input value={names[s] ?? ''} onChange={(e) => setNames({ ...names, [s]: e.target.value })} />
          </label>
        ))}
      </div>
      <div className="row">
        <button type="button" onClick={() => download(`${base}.txt`, toText(result.turns, names), 'text/plain')}>
          {t('extract.downloadText')}
        </button>
        <button type="button" onClick={() => download(`${base}.srt`, toSrt(result.turns, names), 'application/x-subrip')}>
          {t('extract.downloadSrt')}
        </button>
        <button type="button" onClick={() => download(`${base}.json`, toJson(result.turns, names), 'application/json')}>
          {t('extract.downloadJson')}
        </button>
      </div>
      <ol className="turns">
        {result.turns.map((turn, i) => (
          <li key={i}>
            <span className="muted">[{clock(turn.start)}]</span> <strong>{speakerName(turn.speaker, names)}</strong>: {turn.text}
          </li>
        ))}
      </ol>
    </section>
  )
}
