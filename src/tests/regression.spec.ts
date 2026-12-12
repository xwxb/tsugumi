import { createPinia, setActivePinia } from 'pinia'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { normalizeLikeReactionsForPost } from '~/parsers'
import { fetchGuestDocument } from '~/services/bangumiApi'
import { useTsugumiStore } from '~/stores/tsugumiStore'

describe('Home Native UI Cache-Isolation & Likes Beautifier Regression', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    localStorage.clear()
  })

  it('fetchGuestDocument uses credentials: omit and cache: no-store to prevent poisoning / cache', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      text: async () => '<html><body><div id="featuredItems"></div></body></html>',
    })
    vi.stubGlobal('fetch', fetchMock)

    await fetchGuestDocument('/')

    expect(fetchMock).toHaveBeenCalledTimes(1)
    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe('/')
    expect(init.credentials).toBe('omit')
    expect(init.cache).toBe('no-store')
  })

  it('bootstrapFromCurrentDocument skips background fetches when useNativeUI is enabled', () => {
    localStorage.setItem('tsugumi:use-native', '1')
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    setActivePinia(createPinia())

    const store = useTsugumiStore()
    expect(store.useNativeUI).toBe(true)
    store.bootstrapFromCurrentDocument()

    expect(fetchMock).not.toHaveBeenCalled()
    expect(document.documentElement.classList.contains('tsugumi-takeover')).toBe(false)
  })

  it('normalizeLikeReactionsForPost preserves full clickable user list with deduplication', () => {
    const reactions = normalizeLikeReactionsForPost(
      {
        80: {
          type: 8,
          main_id: 454188,
          value: '80',
          total: 5,
          emoji: '41',
          users: [
            { username: 'alice', nickname: '爱丽丝' },
            { username: 'bob', nickname: 'Bob' },
            { username: 'alice', nickname: '爱丽丝' },
            { username: 'charlie', nickname: '' },
          ],
        },
      },
      '3771627',
      'abc123',
      'bob',
    )

    expect(reactions).toHaveLength(1)
    expect(reactions[0].selected).toBe(true)
    expect(reactions[0].users).toEqual([
      { id: 'alice', name: '爱丽丝', url: '/user/alice' },
      { id: 'bob', name: 'Bob', url: '/user/bob' },
      { id: 'charlie', name: 'charlie', url: '/user/charlie' },
    ])
  })
})
