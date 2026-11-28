import 'uno.css'
import '~/styles/reset.css'
import '~/styles/variables.css'
import '~/styles/main.css'

import { createPinia } from 'pinia'
import { createApp } from 'vue'
import App from '~/App.vue'
import { useTsugumiStore } from '~/stores/tsugumiStore'
import {
  createDevMockBrowser,
  createDevMockChannel,
  createDevMockHome,
  createDevMockMono,
  createDevMockMonoPortal,
  createDevMockMyTimeline,
  createDevMockRakuen,
  createDevMockSubject,
  createDevMockTopic,
  createDevMockUser,
} from './mockData'

const pinia = createPinia()
const app = createApp(App)
app.use(pinia)

const store = useTsugumiStore(pinia)
store.isDevMock = true
store.useNativeUI = false
store.devBrowserResolver = createDevMockBrowser
store.devUserResolver = createDevMockUser
store.devMonoResolver = createDevMockMono
store.devTopicResolver = createDevMockTopic
store.devChannelResolver = createDevMockChannel
store.devMonoPortalResolver = createDevMockMonoPortal
store.devRakuenResolver = createDevMockRakuen
store.homeData = createDevMockHome()
store.myTimelineCache = {
  all: createDevMockMyTimeline(),
  progress: createDevMockMyTimeline().filter(i => i.targetUrl.startsWith('/ep/')),
  subject: createDevMockMyTimeline().filter(i => i.stars),
  say: [],
}
for (const sid of ['400602', '414467', '467461', '424663', '485936', '305429', '490112', '975', '502801', '515759', '459283', '456693']) {
  store.subjectCache[sid] = createDevMockSubject(sid)
}
store.hydrateFromLocation(`${window.location.pathname}${window.location.search}`, false)
store.syncDocumentFlags()

app.mount('#dev-root')
