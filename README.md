# WeRead Reader

基于 Windows 原生 C# 与系统 `WebView2` 的轻量级微信读书独立桌面阅读器：保留原版微信扫码同步、划线批注与书友想法生态，同时提供精细排版、纸感主题、翻页增强与后台休眠省内存能力。

## 主要特性

- **原生轻量壳层**：使用 Windows 内置 `.NET Framework 4.8`（`csc.exe`）与 `WebView2` 编译，无需安装 Visual Studio 或 Rust 工具链。
- **精细排版与字体混排**：枚举本机字体，支持中英文字体独立指定、笔画微描边加粗、行距与页边距实时微调。
- **双层纸感主题**：内置多套纸感色卡、纸张肌理叠加、暖色温遮罩与深色公式智能反色，支持多套预设保存。
- **阅读交互增强**：支持单/双栏切换与窄窗自动单栏、双栏滚轮防抖翻页、页边点击翻页、匀速自动滚屏、`F11` 禅模式、窗口置顶、全局老板键托盘隐藏及后台自动休眠释放内存。
- **个人数据隔离**：微信登录缓存与个人阅读预设均保存在 `%LOCALAPPDATA%\WeReadReader`，不写入程序源码目录。

## 目录结构

```text
src/       C# 宿主窗体、Win32 顶栏/快捷键互操作、字体枚举与桥接层
web/       注入到阅读页面的双层排版引擎、主题系统与悬浮工具栏 UI
tests/     本地双层仿真测试夹具与端到端自动化验证脚本
build.ps1  一键编译脚本（输出到 bin/WeReadReader.exe）
```

## 构建与运行

### 1. 环境要求

- Windows 10 / 11（64 位）
- 系统自带 `.NET Framework 4.8`（`C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe`）
- 系统已安装 [Microsoft Edge WebView2 Runtime](https://developer.microsoft.com/microsoft-edge/webview2/)
- PowerShell 7（`pwsh`）或 Windows PowerShell

### 2. 准备 WebView2 SDK

仓库不包含第三方二进制依赖。构建前从 NuGet 下载 `Microsoft.Web.WebView2`（实测版本 `1.0.4370.26`）并解压到 `vendor/webview2/`：

```powershell
New-Item -ItemType Directory -Path vendor\webview2 -Force | Out-Null
Invoke-WebRequest -Uri "https://www.nuget.org/api/v2/package/Microsoft.Web.WebView2/1.0.4370.26" -OutFile vendor\webview2.zip
Expand-Archive -Path vendor\webview2.zip -DestinationPath vendor\webview2 -Force
Remove-Item vendor\webview2.zip
```

### 3. 编译并启动

```powershell
# 完整编译，产物输出到 bin\WeReadReader.exe
.\build.ps1

# 仅做零警告语法与编译检查
.\build.ps1 -CheckOnly

# 启动阅读器
.\bin\WeReadReader.exe
```

## 自动化测试

运行端到端仿真回归测试（启动真实 `WeReadReader.exe` 对 `tests/fixture-reader.html` 执行完整断言）：

```powershell
.\tests\e2e-runner.ps1
```
