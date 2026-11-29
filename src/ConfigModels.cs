using System;
using System.Collections.Generic;
using System.IO;
using System.Web.Script.Serialization;

namespace WeReadReader
{
    public sealed class AppConfig
    {
        public string activePresetId { get; set; }
        public TypographyConfig typography { get; set; }
        public LayoutConfig layout { get; set; }
        public ThemeConfig theme { get; set; }
        public ShellConfig shell { get; set; }
        public List<PresetItem> presets { get; set; }

        public AppConfig()
        {
            activePresetId = "warm-paper";
            typography = new TypographyConfig();
            layout = new LayoutConfig();
            theme = new ThemeConfig();
            shell = new ShellConfig();
            presets = new List<PresetItem>();
        }

        public static AppConfig CreateDefault()
        {
            AppConfig config = new AppConfig();
            return config;
        }

    }

    public sealed class TypographyConfig
    {
        public string zhFont { get; set; }
        public string enFont { get; set; }
        public string headingFont { get; set; }
        public int fontScalePercent { get; set; }
        public double strokeWeight { get; set; }
        public double lineHeight { get; set; }
        public double paragraphSpacingEm { get; set; }
        public double firstLineIndentEm { get; set; }

        public TypographyConfig()
        {
            zhFont = "LXGW WenKai";
            enFont = "Georgia";
            headingFont = "Source Han Serif SC";
            fontScalePercent = 100;
            strokeWeight = 0.25;
            lineHeight = 1.85;
            paragraphSpacingEm = 0.9;
            firstLineIndentEm = 2.0;
        }
    }

    public sealed class LayoutConfig
    {
        public string columnMode { get; set; }
        public bool columnLocked { get; set; }
        public int autoSingleColumnWidthPx { get; set; }
        public double maxLineWidthEm { get; set; }
        public int marginTopPx { get; set; }
        public int marginBottomPx { get; set; }
        public int marginHorizontalPx { get; set; }
        public int columnGapPx { get; set; }
        public int wheelFlipDebounceMs { get; set; }
        public bool edgeClickFlip { get; set; }
        public int autoScrollSpeedPxPerSec { get; set; }
        public int autoFlipIntervalSec { get; set; }
        public bool zenHideChrome { get; set; }
        public bool miniStatusBar { get; set; }
        public bool statusBarClock { get; set; }

        public LayoutConfig()
        {
            columnMode = "single";
            columnLocked = false;
            autoSingleColumnWidthPx = 920;
            maxLineWidthEm = 36;
            marginTopPx = 28;
            marginBottomPx = 28;
            marginHorizontalPx = 48;
            columnGapPx = 48;
            wheelFlipDebounceMs = 280;
            edgeClickFlip = true;
            autoScrollSpeedPxPerSec = 0;
            autoFlipIntervalSec = 0;
            zenHideChrome = false;
            miniStatusBar = true;
            statusBarClock = true;
        }
    }

    public sealed class ThemeConfig
    {
        public string mode { get; set; }
        public string presetId { get; set; }
        public string cardBackground { get; set; }
        public string gutterBackground { get; set; }
        public string inkColor { get; set; }
        public double paperGrainOpacity { get; set; }
        public double warmthOverlayOpacity { get; set; }
        public bool invertDarkImages { get; set; }
        public bool harmonizeWeReadChrome { get; set; }

        public ThemeConfig()
        {
            mode = "preset";
            presetId = "warm-paper";
            cardBackground = "#F6F1E3";
            gutterBackground = "#EAE3D2";
            inkColor = "#26211C";
            paperGrainOpacity = 0.08;
            warmthOverlayOpacity = 0.05;
            invertDarkImages = true;
            harmonizeWeReadChrome = true;
        }
    }

    public sealed class ShellConfig
    {
        public bool alwaysOnTop { get; set; }
        public string bossKey { get; set; }
        public int suspendAfterHiddenSec { get; set; }
        public WindowBounds windowBounds { get; set; }
        public string lastReaderUrl { get; set; }

        public ShellConfig()
        {
            alwaysOnTop = false;
            bossKey = "Alt+Q";
            suspendAfterHiddenSec = 60;
            windowBounds = new WindowBounds();
            lastReaderUrl = "https://weread.qq.com/";
        }
    }

    public sealed class WindowBounds
    {
        public int x { get; set; }
        public int y { get; set; }
        public int width { get; set; }
        public int height { get; set; }
        public bool maximized { get; set; }

        public WindowBounds()
        {
            x = 160;
            y = 90;
            width = 1280;
            height = 860;
            maximized = false;
        }
    }

    public sealed class PresetItem
    {
        public string id { get; set; }
        public string name { get; set; }
        public bool builtIn { get; set; }
        public TypographyConfig typography { get; set; }
        public LayoutConfig layout { get; set; }
        public ThemeConfig theme { get; set; }

        public PresetItem()
        {
            id = "";
            name = "";
            builtIn = false;
            typography = new TypographyConfig();
            layout = new LayoutConfig();
            theme = new ThemeConfig();
        }
    }

    public sealed class FontEntry
    {
        public string family { get; set; }
        public string displayName { get; set; }
        public string fileName { get; set; }
        public string scope { get; set; }
        public string url { get; set; }
        public string format { get; set; }
    }

    public sealed class ShellState
    {
        public bool alwaysOnTop { get; set; }
        public string bossKey { get; set; }
        public bool zenMode { get; set; }
        public bool maximized { get; set; }
        public bool suspended { get; set; }
    }

    public sealed class ChromeTokenPayload
    {
        public bool isDark { get; set; }
        public string titlebarBg { get; set; }
        public string titlebarBorder { get; set; }
        public string titlebarFg { get; set; }
        public string titlebarFgMuted { get; set; }
        public string titlebarHoverBg { get; set; }
        public string titlebarPressedBg { get; set; }
        public string titlebarActiveBg { get; set; }
        public string titlebarActiveFg { get; set; }
        public string closeHoverBg { get; set; }
        public string closeHoverFg { get; set; }
        public string accent { get; set; }
    }

    public sealed class BridgeEnvelope
    {
        public string type { get; set; }
        public object payload { get; set; }
    }

    public sealed class ReaderMeta
    {
        public bool isReaderPage { get; set; }
        public string chapterTitle { get; set; }
        public string progressText { get; set; }
        public double progressPercent { get; set; }
        public string effectiveColumnMode { get; set; }
        public bool columnLocked { get; set; }
        public bool autoScrolling { get; set; }
        public bool autoFlipping { get; set; }
        public bool nativeTocAvailable { get; set; }
        public bool nativeNotesAvailable { get; set; }

        public ReaderMeta()
        {
            chapterTitle = "";
            progressText = "";
            effectiveColumnMode = "single";
        }
    }

    public sealed class InitPayload
    {
        public AppConfig config { get; set; }
        public List<FontEntry> fonts { get; set; }
        public ShellState shellState { get; set; }
        public Dictionary<string, string> fontHosts { get; set; }
    }

    public static class ConfigJson
    {
        public const string ProductFolderName = "WeReadReader";
        public const string SystemFontHost = "https://localfonts-sys.wereadreader.internal";
        public const string UserFontHost = "https://localfonts-user.wereadreader.internal";

        public static string LocalDataPath
        {
            get
            {
                string localData = Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
                if (String.IsNullOrEmpty(localData)) throw new InvalidOperationException("Local application data path is unavailable.");
                return Path.Combine(localData, ProductFolderName);
            }
        }

        public static string ConfigPath { get { return Path.Combine(LocalDataPath, "config.json"); } }
        public static string WebView2DataPath { get { return Path.Combine(LocalDataPath, "WebView2Data"); } }

        public static string Serialize(AppConfig config)
        {
            if (config == null) throw new ArgumentNullException("config");
            JavaScriptSerializer serializer = new JavaScriptSerializer();
            return serializer.Serialize(config);
        }

        public static AppConfig DeserializeConfig(string json)
        {
            if (String.IsNullOrWhiteSpace(json)) throw new ArgumentException("Configuration JSON is empty.", "json");
            JavaScriptSerializer serializer = new JavaScriptSerializer();
            Dictionary<string, object> raw = serializer.DeserializeObject(json) as Dictionary<string, object>;
            if (raw == null) throw new InvalidOperationException("Configuration JSON must be an object.");
            string[] required = new string[] { "typography", "layout", "theme", "shell" };
            for (int i = 0; i < required.Length; i++) if (!raw.ContainsKey(required[i])) throw new InvalidOperationException("Configuration is missing " + required[i] + ".");
            AppConfig config = serializer.Deserialize<AppConfig>(json);
            if (config == null) throw new InvalidOperationException("Configuration JSON produced no AppConfig.");
            if (config.typography == null) throw new InvalidOperationException("Configuration is missing typography.");
            if (config.layout == null) throw new InvalidOperationException("Configuration is missing layout.");
            if (config.theme == null) throw new InvalidOperationException("Configuration is missing theme.");
            if (config.shell == null) throw new InvalidOperationException("Configuration is missing shell.");
            if (config.shell.windowBounds == null) throw new InvalidOperationException("Configuration is missing shell.windowBounds.");
            if (config.presets == null) config.presets = new List<PresetItem>();
            if (String.IsNullOrEmpty(config.layout.columnMode)) config.layout.columnMode = "single";
            if (config.theme.mode == "preset" && String.IsNullOrEmpty(config.theme.presetId)) config.theme.presetId = "warm-paper";
            return config;
        }
    }
}
