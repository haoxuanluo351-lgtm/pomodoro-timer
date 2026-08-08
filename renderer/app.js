'use strict'

// ===================== DOM 与常量 =====================
const $ = (id) => document.getElementById(id)
const ringFg = $('ringFg')
const CIRCUMFERENCE = 2 * Math.PI * 118 // 圆环周长（r=118）

const MODES = {
  focus: { label: '专注' },
  short: { label: '短休息' },
  long:  { label: '长休息' }
}

// ===================== 本地存储 =====================
const store = {
  get (key, fallback) {
    try {
      const raw = localStorage.getItem(key)
      return raw == null ? fallback : JSON.parse(raw)
    } catch { return fallback }
  },
  set (key, val) {
    try { localStorage.setItem(key, JSON.stringify(val)) } catch { /* 忽略 */ }
  }
}

// ===================== 应用状态 =====================
const settings = Object.assign(
  { focus: 25, short: 5, long: 15, auto: true, sound: true, notify: true },
  store.get('settings', {})
)

const state = {
  mode: store.get('mode', 'focus'),
  running: false,
  endTime: 0,
  remaining: 0,            // 毫秒
  cycle: store.get('cycle', 0)  // 本轮已完成的专注数
}

let tasks = store.get('tasks', [])                 // {id, text, done, pomodoros}
let currentTaskId = store.get('currentTaskId', null)
let stats = Object.assign(
  { byDate: {}, total: 0, focusMinutes: 0 },
  store.get('stats', {})
)

// ===================== 工具函数 =====================
const durationMs = (mode) => (settings[mode] || settings.focus) * 60000

function todayKey () {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function fmt (ms) {
  const total = Math.max(0, Math.ceil(ms / 1000))
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = total % 60
  const mm = String(m).padStart(2, '0')
  const ss = String(s).padStart(2, '0')
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`
}

const clampInt = (v, min, max, def) => {
  const n = parseInt(v, 10)
  if (Number.isNaN(n)) return def
  return Math.min(max, Math.max(min, n))
}

// ===================== 计时引擎 =====================
function startTimer () {
  if (state.running) return
  state.running = true
  state.endTime = Date.now() + state.remaining
  updateStartBtn()
}

function pauseTimer () {
  if (!state.running) return
  state.remaining = Math.max(0, state.endTime - Date.now())
  state.running = false
  updateStartBtn()
}

function resetTimer () {
  state.running = false
  state.remaining = durationMs(state.mode)
  renderTime()
  updateStartBtn()
}

// 切换模式（tab 点击 / 阶段结束）
function switchMode (mode, opts = {}) {
  state.mode = mode
  state.running = false
  state.remaining = durationMs(mode)
  persistState()
  if (opts.autoStart) startTimer()
  render()
}

// 跳过当前阶段：不累计番茄数
function skipPhase () {
  const next = state.mode === 'focus'
    ? (state.cycle % 4 === 0 ? 'long' : 'short')
    : 'focus'
  switchMode(next, { autoStart: settings.auto })
}

// 阶段自然结束
function completePhase () {
  const finished = state.mode
  let next
  if (finished === 'focus') {
    state.cycle += 1
    recordFocus()
    next = state.cycle % 4 === 0 ? 'long' : 'short'
  } else {
    next = 'focus'
  }
  const msgs = {
    focus: ['专注结束', '休息一下，做几个深呼吸吧 🍅'],
    short: ['短休息结束', '回来继续专注吧'],
    long:  ['长休息结束', '新一轮专注开始啦']
  }
  playChime()
  notify(msgs[finished][0], msgs[finished][1])
  switchMode(next, { autoStart: settings.auto })
}

function recordFocus () {
  const mins = settings.focus
  const key = todayKey()
  const day = stats.byDate[key] || { count: 0, minutes: 0 }
  day.count += 1
  day.minutes += mins
  stats.byDate[key] = day
  stats.total += 1
  stats.focusMinutes += mins
  store.set('stats', stats)

  if (currentTaskId) {
    const t = tasks.find(x => x.id === currentTaskId)
    if (t) {
      t.pomodoros = (t.pomodoros || 0) + 1
      persistTasks()
    }
  }
}

// 计时心跳：以目标时间戳为准，避免 setInterval 漂移
setInterval(() => {
  if (!state.running) return
  const remain = state.endTime - Date.now()
  if (remain <= 0) { completePhase(); return }
  state.remaining = remain
  renderTime()
}, 200)

// ===================== 渲染 =====================
function render () {
  document.querySelectorAll('.mode-btn').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.mode === state.mode)
  })
  ringFg.classList.toggle('break-mode', state.mode !== 'focus')
  $('phaseLabel').textContent = MODES[state.mode].label
  renderTime()
  renderDots()
  renderTasks()
  renderStats()
  updateStartBtn()
}

function renderTime () {
  const total = durationMs(state.mode)
  const frac = total ? state.remaining / total : 0
  ringFg.style.strokeDasharray = CIRCUMFERENCE
  ringFg.style.strokeDashoffset = CIRCUMFERENCE * (1 - frac)
  $('timeDisplay').textContent = fmt(state.remaining)
  document.title = `${fmt(state.remaining)} · ${MODES[state.mode].label}`
}

function renderDots () {
  const n = state.cycle % 4
  $('cycleDots').innerHTML = Array.from({ length: 4 }, (_, i) =>
    `<span class="${i < n ? 'filled' : ''}"></span>`
  ).join('')
}

function updateStartBtn () {
  const btn = $('startBtn')
  btn.textContent = state.running ? '暂 停' : '开 始'
  btn.classList.toggle('running', state.running)
}

// ---------- 任务清单 ----------
function renderTasks () {
  const list = $('taskList')
  list.innerHTML = ''
  $('taskEmpty').style.display = tasks.length ? 'none' : ''
  tasks.forEach(t => {
    const li = document.createElement('li')
    li.className = (t.done ? 'done ' : '') + (t.id === currentTaskId ? 'selected' : '')
    li.title = t.done ? '' : '点击设为当前专注任务'

    const tick = document.createElement('span')
    tick.className = 'tick'
    tick.textContent = '✓'
    tick.addEventListener('click', e => {
      e.stopPropagation()
      t.done = !t.done
      if (t.done && t.id === currentTaskId) currentTaskId = null
      persistTasks()
      renderTasks()
    })

    const txt = document.createElement('span')
    txt.className = 'task-text'
    txt.textContent = t.text
    txt.title = t.text

    const badge = document.createElement('span')
    badge.className = 'task-count'
    badge.textContent = `🍅 ${t.pomodoros || 0}`

    const del = document.createElement('button')
    del.className = 'del-btn'
    del.textContent = '✕'
    del.title = '删除任务'
    del.addEventListener('click', e => {
      e.stopPropagation()
      tasks = tasks.filter(x => x.id !== t.id)
      if (currentTaskId === t.id) currentTaskId = null
      persistTasks()
      renderTasks()
    })

    li.addEventListener('click', () => {
      if (t.done) return
      currentTaskId = currentTaskId === t.id ? null : t.id
      persistTasks()
      renderTasks()
    })

    li.append(tick, txt, badge, del)
    list.appendChild(li)
  })
  renderCurrentTask()
}

function renderCurrentTask () {
  const t = tasks.find(x => x.id === currentTaskId)
  $('currentTaskName').textContent = t ? t.text : '未选择任务'
  $('currentTaskBox').style.display = t ? 'flex' : 'none'
}

function persistTasks () {
  store.set('tasks', tasks)
  store.set('currentTaskId', currentTaskId)
}

// ---------- 统计 ----------
function renderStats () {
  const key = todayKey()
  const day = stats.byDate[key] || { count: 0, minutes: 0 }
  $('statCount').textContent = day.count
  $('statMinutes').textContent = day.minutes
  $('statTotal').textContent = stats.total
  renderChart()
}

// 最近 7 天条形图（单序列：高度表数量，今日高亮）
function renderChart () {
  const week = ['日', '一', '二', '三', '四', '五', '六']
  const days = []
  for (let i = 6; i >= 0; i--) {
    const d = new Date()
    d.setDate(d.getDate() - i)
    const m = String(d.getMonth() + 1).padStart(2, '0')
    const dd = String(d.getDate()).padStart(2, '0')
    days.push({
      key: `${d.getFullYear()}-${m}-${dd}`,
      count: (stats.byDate[`${d.getFullYear()}-${m}-${dd}`] || {}).count || 0,
      wd: week[d.getDay()],
      md: `${d.getMonth() + 1}月${d.getDate()}日`
    })
  }

  const max = Math.max(1, ...days.map(d => d.count))
  const W = 336, H = 72
  const slot = W / 7
  const barW = 22
  const base = 60          // 基线 y
  const maxH = base - 16   // 柱最高高度

  let svg = ''
  days.forEach((d, i) => {
    const cx = slot * i + slot / 2
    const h = d.count ? Math.max(5, (d.count / max) * maxH) : 2
    const y = base - h
    const isToday = i === 6
    svg += `<rect class="${isToday ? 'bar-today' : 'bar-past'}" x="${(cx - barW / 2).toFixed(1)}" y="${y}" width="${barW}" height="${h}" rx="4"><title>${d.md} · ${d.count} 个番茄</title></rect>`
    // 直接标注今日数值（其余日期用悬浮提示）
    if (isToday) {
      svg += `<text class="chart-label today" x="${cx}" y="${y - 5}">${d.count}</text>`
    }
    svg += `<text class="chart-label" x="${cx}" y="${H - 3}">${d.wd}</text>`
  })
  $('weekChart').innerHTML = svg
}

// ===================== 提示音与通知 =====================
let audioCtx = null
function playChime () {
  if (!settings.sound) return
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)()
    const now = audioCtx.currentTime
    ;[[523.25, 0], [659.25, 0.18], [783.99, 0.36]].forEach(([freq, t]) => {
      const osc = audioCtx.createOscillator()
      const gain = audioCtx.createGain()
      osc.type = 'sine'
      osc.frequency.value = freq
      gain.gain.setValueAtTime(0.0001, now + t)
      gain.gain.exponentialRampToValueAtTime(0.3, now + t + 0.03)
      gain.gain.exponentialRampToValueAtTime(0.0001, now + t + 0.6)
      osc.connect(gain).connect(audioCtx.destination)
      osc.start(now + t)
      osc.stop(now + t + 0.7)
    })
  } catch { /* 忽略音频错误 */ }
}

function notify (title, body) {
  if (!settings.notify) return
  try {
    if (Notification.permission === 'granted') {
      new Notification(title, { body })
    } else if (Notification.permission !== 'denied') {
      Notification.requestPermission().then(p => {
        if (p === 'granted') new Notification(title, { body })
      })
    }
  } catch { /* 忽略通知错误 */ }
}

// ===================== 设置 =====================
function openSettings () {
  $('setFocus').value = settings.focus
  $('setShort').value = settings.short
  $('setLong').value = settings.long
  $('setAuto').checked = settings.auto
  $('setSound').checked = settings.sound
  $('setNotify').checked = settings.notify
  $('settingsBackdrop').hidden = false
}

function closeSettings () {
  $('settingsBackdrop').hidden = true
}

function applySettings () {
  settings.focus = clampInt($('setFocus').value, 1, 120, 25)
  settings.short = clampInt($('setShort').value, 1, 60, 5)
  settings.long = clampInt($('setLong').value, 1, 60, 15)
  settings.auto = $('setAuto').checked
  settings.sound = $('setSound').checked
  settings.notify = $('setNotify').checked
  store.set('settings', settings)
  if (!state.running) {          // 未运行时立即应用新时长
    state.remaining = durationMs(state.mode)
    renderTime()
  }
  closeSettings()
}

// ===================== 事件绑定 =====================
document.querySelectorAll('.mode-btn').forEach(btn => {
  btn.addEventListener('click', () => switchMode(btn.dataset.mode))
})
$('startBtn').addEventListener('click', () => state.running ? pauseTimer() : startTimer())
$('resetBtn').addEventListener('click', resetTimer)
$('skipBtn').addEventListener('click', skipPhase)

$('taskForm').addEventListener('submit', e => {
  e.preventDefault()
  const input = $('taskInput')
  const text = input.value.trim()
  if (!text) return
  tasks.push({ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), text, done: false, pomodoros: 0 })
  input.value = ''
  persistTasks()
  renderTasks()
})

$('clearDoneBtn').addEventListener('click', () => {
  tasks = tasks.filter(t => !t.done)
  if (currentTaskId && !tasks.some(t => t.id === currentTaskId)) currentTaskId = null
  persistTasks()
  renderTasks()
})

$('settingsBtn').addEventListener('click', openSettings)
$('settingsDone').addEventListener('click', applySettings)
$('settingsBackdrop').addEventListener('click', e => {
  if (e.target === $('settingsBackdrop')) closeSettings()
})
document.querySelectorAll('.set-row input, .switch-row input').forEach(el => {
  el.addEventListener('keydown', e => {
    if (e.key === 'Enter') applySettings()
  })
})

// 空格键：开始 / 暂停（输入框中除外）
window.addEventListener('keydown', e => {
  const tag = e.target.tagName
  if (tag === 'INPUT' || tag === 'TEXTAREA') return
  if (e.code === 'Space' && !$('settingsBackdrop').hidden) return
  if (e.code === 'Space') {
    e.preventDefault()
    state.running ? pauseTimer() : startTimer()
  }
})

// ===================== 持久化辅助 =====================
function persistState () {
  store.set('mode', state.mode)
  store.set('cycle', state.cycle)
}

// ===================== 初始化 =====================
state.remaining = durationMs(state.mode)
render()
