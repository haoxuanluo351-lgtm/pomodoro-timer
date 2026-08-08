// 番茄钟 —— 预加载脚本（安全的桥接层）
const { contextBridge } = require('electron')

contextBridge.exposeInMainWorld('pomodoro', {
  platform: process.platform,
  versions: process.versions
})
