# 🍅 番茄钟

一个用 Electron 打造的桌面番茄钟（Pomodoro），深色主题，界面简洁。

## 功能

- **计时**：25 分钟专注 / 5 分钟短休息 / 15 分钟长休息，每完成 4 个专注自动进入长休息，可自动衔接下一阶段
- **任务清单**：添加任务，点击设为「当前专注任务」，每完成一个专注该任务会累积 🍅 数量
- **统计**：记录今日番茄数与专注分钟、历史累计，以及最近 7 天完成数量的迷你图表
- **提示**：阶段结束播放三音阶提示音 + 系统通知（可在设置中关闭）
- **设置**：自定义三档时长、自动开始、提示音、系统通知开关，数据本地保存
- **快捷操作**：按 `空格` 开始 / 暂停计时

## 运行

```bash
npm install     # 首次运行需要，下载 Electron
npm start       # 启动应用
```

## 打包成安装程序

```bash
npm run dist
```

生成的安装包位于 `dist/` 目录，双击即可安装（NSIS 安装器，可自选安装目录）。

> 提示：如果下载 Electron 较慢，可先设置镜像源再安装：
>
> ```bash
> npm config set registry https://registry.npmmirror.com
> npm config set electron_mirror https://npmmirror.com/mirrors/electron/
> ```

## 目录结构

```
├── main.js               # 主进程：创建窗口
├── preload.js            # 预加载：安全桥接
├── renderer/
│   ├── index.html        # 界面结构
│   ├── style.css         # 样式
│   └── app.js            # 计时、任务、统计逻辑
├── assets/icon.png       # 应用图标
└── scripts/make_icon.py  # 图标生成脚本（纯 Python 标准库）
```

## 数据存储

所有数据保存在 Electron 的本地 localStorage 中（设置、任务、统计、当前模式），关闭应用不丢失，重新打开会恢复。
