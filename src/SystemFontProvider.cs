using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using Microsoft.Win32;
using Microsoft.Web.WebView2.Core;

namespace WeReadReader
{
    public sealed class SystemFontProvider
    {
        private const string SystemKey = "SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\Fonts";
        private const string UserKey = "SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\Fonts";
        private readonly string systemDir = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Windows), "Fonts");
        private readonly string userDir = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Microsoft\\Windows\\Fonts");

        public List<FontEntry> Refresh()
        {
            Dictionary<string, FontEntry> unique = new Dictionary<string, FontEntry>(StringComparer.OrdinalIgnoreCase);
            Scan(Registry.LocalMachine, SystemKey, systemDir, "system", ConfigJson.SystemFontHost, unique);
            Scan(Registry.CurrentUser, UserKey, userDir, "user", ConfigJson.UserFontHost, unique);
            return unique.Values.OrderBy(functionEntry => functionEntry.displayName, StringComparer.OrdinalIgnoreCase).ThenBy(functionEntry => functionEntry.fileName, StringComparer.OrdinalIgnoreCase).ToList();
        }

        private static void Scan(RegistryKey hive, string keyPath, string directory, string scope, string host, Dictionary<string, FontEntry> unique)
        {
            using (RegistryKey key = hive.OpenSubKey(keyPath, false))
            {
                if (key == null) return;
                foreach (string valueName in key.GetValueNames())
                {
                    string raw = Convert.ToString(key.GetValue(valueName, ""));
                    if (String.IsNullOrWhiteSpace(raw)) continue;
                    string fileName = raw.Trim().Trim('"');
                    string fullPath = Path.IsPathRooted(fileName) ? fileName : Path.Combine(directory, fileName);
                    string mappedDir = Path.GetFullPath(directory).TrimEnd(Path.DirectorySeparatorChar) + Path.DirectorySeparatorChar;
                    string normalized = Path.GetFullPath(fullPath);
                    if (!normalized.StartsWith(mappedDir, StringComparison.OrdinalIgnoreCase)) continue;
                    fullPath = normalized;
                    string extension = Path.GetExtension(fullPath).ToLowerInvariant();
                    if (!File.Exists(fullPath) || (extension != ".ttf" && extension != ".otf" && extension != ".ttc")) continue;
                    string displayName = CleanDisplayName(valueName);
                    string family = CleanFamily(displayName);
                    if (unique.ContainsKey(displayName)) continue;
                    unique.Add(displayName, new FontEntry {
                        family = family,
                        displayName = displayName,
                        fileName = Path.GetFileName(fullPath),
                        scope = scope,
                        url = host.TrimEnd('/') + "/" + Uri.EscapeDataString(Path.GetFileName(fullPath)),
                        format = extension == ".ttf" ? "truetype" : (extension == ".otf" ? "opentype" : "")
                    });
                }
            }
        }

        private static string CleanDisplayName(string value)
        {
            string result = (value ?? "").Trim();
            while (result.EndsWith(")", StringComparison.Ordinal))
            {
                int open = result.LastIndexOf('(');
                if (open < 0) break;
                result = result.Substring(0, open).Trim();
            }
            return String.IsNullOrWhiteSpace(result) ? "Unknown Font" : result;
        }

        private static string CleanFamily(string value)
        {
            string result = (value ?? "").Replace("\"", "").Replace("'", "").Replace("\\", " ").Trim();
            return String.IsNullOrWhiteSpace(result) ? "Local Font" : result;
        }

        public void MapVirtualHosts(CoreWebView2 coreWebView2)
        {
            if (coreWebView2 == null) throw new ArgumentNullException("coreWebView2");
            CoreWebView2HostResourceAccessKind corsAccess = CorsAccessKind();
            coreWebView2.SetVirtualHostNameToFolderMapping("localfonts-sys.wereadreader.internal", systemDir, corsAccess);
            if (!Directory.Exists(userDir)) Directory.CreateDirectory(userDir);
            coreWebView2.SetVirtualHostNameToFolderMapping("localfonts-user.wereadreader.internal", userDir, corsAccess);
        }

        private static CoreWebView2HostResourceAccessKind CorsAccessKind()
        {
            // Newer WebView2 names the CORS-enabled value AllowCors; this pinned SDK exposes the same behavior as Allow.
            CoreWebView2HostResourceAccessKind value;
            if (Enum.TryParse("AllowCors", out value)) return value;
            return CoreWebView2HostResourceAccessKind.Allow;
        }
    }
}


