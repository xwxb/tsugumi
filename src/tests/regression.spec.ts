import { createPinia, setActivePinia } from 'pinia'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { normalizeLikeReactionsForPost } from '~/parsers'
import { fetchGuestDocument, parseCalendarPageDocument, parseEditFormDocument } from '~/services/bangumiApi'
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

  it('parseCalendarPageDocument extracts all weekdays from /calendar HTML fallback', () => {
    const html = `
      <dl class="week Mon"><dd><ul class="coverList">
        <li style="background:url('//lain.bgm.tv/pic/cover/c/00/01/1001.jpg')">
          <div class="info"><p><a href="/subject/1001" class="nav">周一测试番</a></p><small><a href="/subject/1001">Monday Anime</a></small></div>
        </li>
      </ul></dd></dl>
      <dl class="week Sat"><dd><ul class="coverList">
        <li><a href="/subject/1006" title="Saturday JP<br /><small>周六测试番</small>"><img src="//lain.bgm.tv/pic/cover/c/00/06/1006.jpg"></a></li>
      </ul></dd></dl>
    `
    const doc = new DOMParser().parseFromString(html, 'text/html')
    const map = parseCalendarPageDocument(doc, new Set(['1001']))
    expect(map[1]).toHaveLength(1)
    expect(map[1][0].title).toBe('周一测试番')
    expect(map[1][0].following).toBe(true)
    expect(map[6]).toHaveLength(1)
    expect(map[6][0].title).toBe('周六测试番')
    expect(map[6][0].following).toBe(false)
  })

  it('parseEditFormDocument extracts title, BBCode content, tags, public radio, and preserves hidden/related fields', () => {
    const html = `
      <form action="/blog/9988/edit" method="post">
        <input type="hidden" name="formhash" value="fh123456">
        <input type="text" name="title" value="我的长评标题">
        <textarea name="content">[b]正文内容[/b] (bgm38)</textarea>
        <input type="text" name="tags" value="动画 考据">
        <input type="radio" id="pub1" name="public" value="1" checked><label for="pub1">公开</label>
        <input type="radio" id="pub0" name="public" value="0"><label for="pub0">仅好友可见</label>
        <input type="checkbox" name="related_subject[]" value="400602" checked>
        <input type="submit" name="submit" value="保存修改">
      </form>
    `
    const doc = new DOMParser().parseFromString(html, 'text/html')
    const form = parseEditFormDocument(doc, '/blog/9988/edit')
    expect(form.action).toBe('/blog/9988/edit')
    expect(form.hasTitle).toBe(true)
    expect(form.title).toBe('我的长评标题')
    expect(form.content).toBe('[b]正文内容[/b] (bgm38)')
    expect(form.hasTags).toBe(true)
    expect(form.tags).toBe('动画 考据')
    expect(form.hasPublic).toBe(true)
    expect(form.publicValue).toBe('1')
    expect(form.publicOptions).toHaveLength(2)
    expect(form.extraFields).toContainEqual(['formhash', 'fh123456'])
    expect(form.extraFields).toContainEqual(['related_subject[]', '400602'])
    expect(form.submitField).toEqual({ name: 'submit', value: '保存修改' })
  })
})
