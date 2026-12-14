import { useEffect, useState } from 'react'
import type { Engine, Support } from './types'

/** 'checking' until the engine has answered; then whether this browser can run it, and if not, why. */
export function useEngineSupport(engine: Engine): Support | 'checking' {
  const [support, setSupport] = useState<Support | 'checking'>('checking')
  useEffect(() => {
    let active = true
    void engine.checkSupport().then((result) => active && setSupport(result))
    return () => {
      active = false
    }
  }, [engine])
  return support
}
