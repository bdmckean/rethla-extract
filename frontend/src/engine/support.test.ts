import { describe, expect, it } from 'vitest'
import { checkWebGpu } from './browserEngine'

describe('checkWebGpu', () => {
  it('is unsupported with no navigator or no gpu object', async () => {
    expect(await checkWebGpu(undefined)).toEqual({ ok: false, reason: 'no-webgpu' })
    expect(await checkWebGpu({})).toEqual({ ok: false, reason: 'no-webgpu' })
  })

  it('reports no-adapter when WebGPU exists but gives no graphics device (the first manual run)', async () => {
    expect(await checkWebGpu({ gpu: { requestAdapter: async () => null } })).toEqual({ ok: false, reason: 'no-adapter' })
    expect(await checkWebGpu({ gpu: { requestAdapter: async () => Promise.reject(new Error('blocked')) } })).toEqual({ ok: false, reason: 'no-adapter' })
  })

  it('is supported when an adapter comes back', async () => {
    expect(await checkWebGpu({ gpu: { requestAdapter: async () => ({}) } })).toEqual({ ok: true })
  })
})
