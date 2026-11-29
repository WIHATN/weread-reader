using System;
using System.Collections.Generic;
using System.Drawing;
using System.IO;
using System.Text;
using System.Threading.Tasks;
using System.Web.Script.Serialization;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

namespace WeReadReader
{
    public sealed class HostWebBridge
    {
        private readonly string dataDir;
        private readonly bool ephemeral;
        private readonly JavaScriptSerializer serializer = new JavaScriptSerializer();
        private readonly SystemFontProvider fontProvider = new SystemFontProvider();
        private AppConfig config;
        private WebView2 webView;
        private string pendingUrl;
        public event EventHandler<ChromeSyncEventArgs> ChromeSynced;
        public event EventHandler FontsRefreshRequested;
        public event EventHandler<ShellActionEventArgs> ShellActionRequested;
        public event EventHandler<TestReportEventArgs> TestReported;
        public NativeShellHost ShellHost { get; set; }
        public bool TestMode { get; set; }

        public HostWebBridge(string userDataDir, bool isEphemeral)
        {
            dataDir = String.IsNullOrWhiteSpace(userDataDir) ? ConfigJson.LocalDataPath : Path.GetFullPath(userDataDir);
            ephemeral = isEphemeral;
            Directory.CreateDirectory(dataDir);
            config = LoadConfig();
        }

        public AppConfig Config { get { return config; } }
        public string DataDirectory { get { return dataDir; } }
        public string InitialUrl { get { return pendingUrl ?? config.shell.lastReaderUrl; } set { pendingUrl = value; } }

        public static void ValidateWebAssets(string exeDir)
        {
            string root = Path.Combine(exeDir, "web");
            string[] required = new string[] { "selectors.js", "design-tokens.js", "ui\\icons.js", "ui\\styles.js", "ui\\weread-harmonize.js", "ui\\toolbar-ui.js", "engine\\state-store.js", "engine\\canvas-pen-hook.js", "engine\\prerender-layout-controller.js", "engine\\paper-theme-controller.js", "engine\\flip-viewport-controller.js", "engine\\bootstrap.js" };
            if (!Directory.Exists(root)) throw new DirectoryNotFoundException(root);
            for (int i = 0; i < required.Length; i++) if (!File.Exists(Path.Combine(root, required[i]))) throw new FileNotFoundException("Required web script is missing.", Path.Combine(root, required[i]));
        }

        private AppConfig LoadConfig()
        {
            string path = Path.Combine(dataDir, "config.json");
            if (!File.Exists(path))
            {
                AppConfig created = AppConfig.CreateDefault();
                WriteConfig(created);
                return created;
            }
            return ConfigJson.DeserializeConfig(File.ReadAllText(path, Encoding.UTF8));
        }

        public void WriteConfig(AppConfig value)
        {
            string path = Path.Combine(dataDir, "config.json");
            string temp = path + ".tmp";
            File.WriteAllText(temp, ConfigJson.Serialize(value), new UTF8Encoding(false));
            if (File.Exists(path)) File.Replace(temp, path, null); else File.Move(temp, path);
        }

        public async Task InitializeAsync(WebView2 control, string url)
        {
            webView = control;
            string webData = Path.Combine(dataDir, "WebView2Data");
            CoreWebView2Environment env = await CoreWebView2Environment.CreateAsync(null, webData);
            await webView.EnsureCoreWebView2Async(env);
            fontProvider.MapVirtualHosts(webView.CoreWebView2);
            webView.CoreWebView2.WebMessageReceived += OnWebMessageReceived;
            webView.CoreWebView2.NavigationCompleted += delegate { };
            string root = Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "web");
            string[] files = new string[] { "selectors.js", "design-tokens.js", "ui\\icons.js", "ui\\styles.js", "ui\\weread-harmonize.js", "ui\\toolbar-ui.js", "engine\\state-store.js", "engine\\canvas-pen-hook.js", "engine\\prerender-layout-controller.js", "engine\\paper-theme-controller.js", "engine\\flip-viewport-controller.js", "engine\\bootstrap.js" };
            for (int i = 0; i < files.Length; i++)
            {
                string file = Path.Combine(root, files[i]);
                if (!File.Exists(file)) throw new FileNotFoundException("Required web script is missing.", file);
                string guarded = "(function(){if(window.top!==window.self)return;var p=location.protocol,h=location.hostname||'';if(p!=='file:'&&!/(^|\\.)weread\\.qq\\.com$/i.test(h))return;\n" + File.ReadAllText(file, Encoding.UTF8) + "\n})();";
                await webView.CoreWebView2.AddScriptToExecuteOnDocumentCreatedAsync(guarded);
            }
            webView.CoreWebView2.Navigate(String.IsNullOrWhiteSpace(url) ? config.shell.lastReaderUrl : url);
        }

        private async void OnWebMessageReceived(object sender, CoreWebView2WebMessageReceivedEventArgs e)
        {
            try
            {
            string json = e.WebMessageAsJson;
            BridgeEnvelope envelope = serializer.Deserialize<BridgeEnvelope>(json);
            if (envelope == null || String.IsNullOrEmpty(envelope.type)) throw new InvalidOperationException("Invalid bridge envelope.");
            Dictionary<string, object> payload = envelope.payload as Dictionary<string, object>;
            if (payload == null) payload = new Dictionary<string, object>();
            if (envelope.type == "web:ready") Send("host:init", BuildInit());
            else if (envelope.type == "config:save") SavePayload(payload);
            else if (envelope.type == "chrome:sync")
            {
                object rawTheme;
                ChromeTokenPayload theme = null;
                if (payload.TryGetValue("themeChrome", out rawTheme)) theme = serializer.Deserialize<ChromeTokenPayload>(serializer.Serialize(rawTheme));
                if (ChromeSynced != null) ChromeSynced(this, new ChromeSyncEventArgs(theme));
            }
            else if (envelope.type == "shell:action")
            {
                string action = GetString(payload, "action");
                if (action == "trustedClick")
                {
                    object rawValue; Dictionary<string, object> value = payload.TryGetValue("value", out rawValue) ? rawValue as Dictionary<string, object> : null;
                    if (value == null) throw new InvalidOperationException("trustedClick value is missing.");
                    if (!value.ContainsKey("x") || !value.ContainsKey("y")) throw new InvalidOperationException("trustedClick coordinates are missing.");
                    double x = Convert.ToDouble(value["x"]); double y = Convert.ToDouble(value["y"]);
                    if (Double.IsNaN(x) || Double.IsInfinity(x) || Double.IsNaN(y) || Double.IsInfinity(y) || x < 0.0 || y < 0.0) throw new InvalidOperationException("trustedClick coordinates are invalid.");
                    await webView.CoreWebView2.CallDevToolsProtocolMethodAsync("Input.dispatchMouseEvent", serializer.Serialize(new Dictionary<string, object> { { "type", "mousePressed" }, { "x", x }, { "y", y }, { "button", "left" }, { "clickCount", 1 } }));
                    await webView.CoreWebView2.CallDevToolsProtocolMethodAsync("Input.dispatchMouseEvent", serializer.Serialize(new Dictionary<string, object> { { "type", "mouseReleased" }, { "x", x }, { "y", y }, { "button", "left" }, { "clickCount", 1 } }));
                }
                else if (ShellActionRequested != null) ShellActionRequested(this, new ShellActionEventArgs(action, payload.ContainsKey("value") ? payload["value"] : null));
            }
            else if (envelope.type == "reader:urlChanged") SaveUrl(GetString(payload, "url"));
            else if (envelope.type == "fonts:requestRefresh") { if (FontsRefreshRequested != null) FontsRefreshRequested(this, EventArgs.Empty); Send("host:fontsUpdated", new Dictionary<string, object> { { "fonts", fontProvider.Refresh() } }); }
            else if (envelope.type == "test:report") { if (TestReported != null) TestReported(this, new TestReportEventArgs(payload)); }
            else if (TestMode && envelope.type == "test:suspendResume") { bool ok = ShellHost != null && await ShellHost.TriggerSuspendAndResumeForTestAsync(); SendTestResult(envelope, "suspendResume", ok, new Dictionary<string, object> { { "suspended", ok }, { "resumed", ok } }); }
            else if (TestMode && envelope.type == "test:hitTest") { Dictionary<string, int> result = ShellHost == null ? new Dictionary<string, int>() : ShellHost.RunNativeHitTestProbe(); Dictionary<string, object> data = new Dictionary<string, object>(); foreach (KeyValuePair<string, int> item in result) data[item.Key] = item.Value; data["chrome"] = ShellHost == null ? null : ShellHost.GetCurrentChrome(); SendTestResult(envelope, "hitTest", true, data); }
            else if (TestMode && envelope.type == "test:resizeWindow") { object raw; Dictionary<string, object> size = payload.TryGetValue("value", out raw) ? raw as Dictionary<string, object> : payload; bool ok = ShellHost != null && size != null; if (ok) ShellHost.SetTestWindowSize(Convert.ToInt32(size["width"]), Convert.ToInt32(size["height"])); SendTestResult(envelope, "resizeWindow", ok, new Dictionary<string, object> { { "logicalWidth", size == null ? 0 : Convert.ToInt32(size["width"]) }, { "logicalHeight", size == null ? 0 : Convert.ToInt32(size["height"]) } }); }
            else if (TestMode && envelope.type == "test:bossKey") { string hotkey = GetString(payload, "hotkey"); if (String.IsNullOrEmpty(hotkey)) hotkey = "Alt+Q"; bool ok = ShellHost != null && ShellHost.RegisterBossKeyForTest(hotkey); SendTestResult(envelope, "bossKey", ok, new Dictionary<string, object> { { "hotkey", hotkey }, { "registered", ok } }); }
            else if (TestMode && envelope.type == "test:toggleZen") { bool zen = ShellHost != null && ShellHost.ToggleZenForTest(); SendTestResult(envelope, "toggleZen", true, new Dictionary<string, object> { { "zenMode", zen } }); }
            else if (TestMode && envelope.type == "test:bossKeyToggle") { Dictionary<string, object> data = ShellHost == null ? new Dictionary<string, object> { { "ok", false } } : ShellHost.TriggerBossKeyHideRestoreForTest(); SendTestResult(envelope, "bossKeyToggle", Convert.ToBoolean(data["ok"]), data); }
            else if (TestMode && envelope.type == "test:doubleClickCaption") { Dictionary<string, object> data = ShellHost == null ? new Dictionary<string, object> { { "ok", false } } : ShellHost.TriggerCaptionDoubleClickForTest(); SendTestResult(envelope, "doubleClickCaption", Convert.ToBoolean(data["ok"]), data); }
            else if (TestMode && envelope.type == "test:clickTitlebarButton") { string button = GetString(payload, "button"); Dictionary<string, object> data = ShellHost == null ? new Dictionary<string, object> { { "button", button }, { "toggled", false }, { "ok", false } } : ShellHost.TriggerTitlebarButtonClickForTest(button); SendTestResult(envelope, "clickTitlebarButton", Convert.ToBoolean(data["ok"]), data); }
            }
            catch (Exception ex)
            {
                Console.Error.WriteLine(ex.ToString());
                if (TestMode) Send("host:error", new Dictionary<string, object> { { "message", ex.Message } });
            }
        }

        private Dictionary<string, object> BuildInit()
        {
            ShellState shell = ShellHost == null ? new ShellState() : ShellHost.GetShellState();
            return new Dictionary<string, object> { { "config", config }, { "fonts", fontProvider.Refresh() }, { "shellState", shell }, { "fontHosts", new Dictionary<string, string> { { "system", ConfigJson.SystemFontHost }, { "user", ConfigJson.UserFontHost } } } };
        }

        public List<FontEntry> RefreshFonts() { return fontProvider.Refresh(); }

        private void SavePayload(Dictionary<string, object> payload)
        {
            object raw;
            if (!payload.TryGetValue("config", out raw)) throw new InvalidOperationException("config:save missing config.");
            ShellConfig prevShell = config.shell;
            AppConfig next = ConfigJson.DeserializeConfig(serializer.Serialize(raw));
            next.shell.alwaysOnTop = prevShell.alwaysOnTop;
            next.shell.bossKey = prevShell.bossKey;
            next.shell.windowBounds = prevShell.windowBounds;
            next.shell.lastReaderUrl = prevShell.lastReaderUrl;
            config = next;
            if (ShellHost != null) ShellHost.ApplyRuntimeShellConfig(config.shell);
            if (!ephemeral) WriteConfig(config);
        }

        private void SaveUrl(string url)
        {
            if (ephemeral || String.IsNullOrWhiteSpace(url) || url.StartsWith("file:", StringComparison.OrdinalIgnoreCase) || url.StartsWith("data:", StringComparison.OrdinalIgnoreCase)) return;
            config.shell.lastReaderUrl = url;
            WriteConfig(config);
        }

        public void Send(string type, object payload)
        {
            if (webView == null || webView.CoreWebView2 == null) return;
            webView.CoreWebView2.PostWebMessageAsJson(serializer.Serialize(new Dictionary<string, object> { { "type", type }, { "payload", payload ?? new object() } }));
        }
        public void SendCommand(string command) { Send("host:command", new Dictionary<string, object> { { "command", command } }); }
        private void SendTestResult(BridgeEnvelope envelope, string action, bool ok, object data)
        {
            object requestId;
            string id = envelope.payload is Dictionary<string, object> && ((Dictionary<string, object>)envelope.payload).TryGetValue("requestId", out requestId) ? Convert.ToString(requestId) : "";
            Send("host:testResult", new Dictionary<string, object> { { "requestId", id }, { "action", action }, { "ok", ok }, { "data", data ?? new object() } });
        }
        private static string GetString(Dictionary<string, object> p, string key) { object value; return p.TryGetValue(key, out value) ? Convert.ToString(value) : ""; }
    }

    public sealed class ShellActionEventArgs : EventArgs { public readonly string Action; public readonly object Value; public ShellActionEventArgs(string action, object value) { Action = action; Value = value; } }
    public sealed class TestReportEventArgs : EventArgs { public readonly Dictionary<string, object> Payload; public TestReportEventArgs(Dictionary<string, object> payload) { Payload = payload; } }
    public sealed class ChromeSyncEventArgs : EventArgs { public readonly ChromeTokenPayload ThemeChrome; public ChromeSyncEventArgs(ChromeTokenPayload themeChrome) { ThemeChrome = themeChrome; } }
}

