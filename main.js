// 番茄钟 —— Electron 主进程
const { app, BrowserWindow } = require('electron')
const path = require('path')

function createWindow () {
  const win = new BrowserWindow({
    width: 460,
    height: 720,
    resizable: false,
    maximizable: false,
    title: '番茄钟',
    backgroundColor: '#17171f',
    titleBarStyle: 'hidden', // 隐藏系统标题栏，仅保留原生窗口按钮
    autoHideMenuBar: true,
    icon: path.join(__dirname, 'assets', 'icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      spellcheck: false
    }
  })

  win.setMenuBarVisibility(false)
  win.loadFile(path.join(__dirname, 'renderer', 'index.html'))
}

app.whenReady().then(() => {
  // Windows 下系统通知必须设置 AppUserModelId，否则不弹
  app.setAppUserModelId('com.example.pomodoro')
  createWindow()

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
