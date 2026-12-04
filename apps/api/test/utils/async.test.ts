import { describe, test, expect, vi } from 'vitest'
import { withTimeout, deriveScreenshotKey } from '@/utils/async'

describe('withTimeout', () => {
  test('resolves when promise completes before timeout', async () => {
    const result = await withTimeout(Promise.resolve('ok'), 1000)
    expect(result).toBe('ok')
  })

  test('rejects when promise exceeds timeout', async () => {
    vi.useFakeTimers()
    const slow = new Promise(resolve => setTimeout(resolve, 5000))
    const p = withTimeout(slow, 100)
    vi.advanceTimersByTime(100)
    await expect(p).rejects.toThrow('Operation timed out')
    vi.useRealTimers()
  })

  test('uses custom timeout message', async () => {
    vi.useFakeTimers()
    const slow = new Promise(resolve => setTimeout(resolve, 5000))
    const p = withTimeout(slow, 50, 'Custom timeout')
    vi.advanceTimersByTime(50)
    await expect(p).rejects.toThrow('Custom timeout')
    vi.useRealTimers()
  })

  test('propagates promise rejection', async () => {
    const failing = Promise.reject(new Error('boom'))
    await expect(withTimeout(failing, 1000)).rejects.toThrow('boom')
  })

  test('clears timer after promise resolves', async () => {
    const clearSpy = vi.spyOn(globalThis, 'clearTimeout')
    await withTimeout(Promise.resolve(42), 5000)
    expect(clearSpy).toHaveBeenCalled()
    clearSpy.mockRestore()
  })
})

describe('deriveScreenshotKey', () => {
  test('keeps snapshot bundle bodies under screenshot/', () => {
    expect(deriveScreenshotKey('html/body/0b2c4d6e-uuid.html')).toBe('screenshot/body/0b2c4d6e-uuid.jpg')
  })

  test('keeps legacy parse keys under screenshot/', () => {
    expect(deriveScreenshotKey('html/parse/workflow_123_456.1700000000000.html')).toBe('screenshot/parse/workflow_123_456.1700000000000.jpg')
  })

  test.each(['other/path/file.html', 'html/body/nested/file.html', 'html/body/file.htm', 'pdf/body/file.pdf', 'html/file.html'])('rejects %s', key => {
    expect(() => deriveScreenshotKey(key)).toThrow('Unsupported screenshot content key')
  })
})
