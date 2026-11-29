using System;
using System.Drawing;
using System.Runtime.InteropServices;

namespace WeReadReader
{
    public static class Win32Interop
    {
        public const int WM_NCHITTEST = 0x0084;
        public const int WM_NCCALCSIZE = 0x0083;
        public const int WM_HOTKEY = 0x0312;
        public const int WM_FONTCHANGE = 0x001D;
        public const int WM_DPICHANGED = 0x02E0;
        public const int WM_NCLBUTTONDBLCLK = 0x00A3;
        public const int WM_NCLBUTTONUP = 0x00A2;
        public const int WM_LBUTTONDOWN = 0x0201, WM_LBUTTONUP = 0x0202, WM_MOUSELEAVE = 0x02A3, WM_NCMOUSEMOVE = 0x00A0, WM_NCMOUSELEAVE = 0x02A2, WM_NCLBUTTONDOWN = 0x00A1;
        public const int WS_THICKFRAME = 0x00040000, WS_MAXIMIZEBOX = 0x00010000, WS_MINIMIZEBOX = 0x00020000, WS_CAPTION = 0x00C00000, WS_SYSMENU = 0x00080000;
        public const int SM_CXSIZEFRAME = 32, SM_CYSIZEFRAME = 33, SM_CXPADDEDBORDER = 92, SWP_NOZORDER = 4, SWP_NOACTIVATE = 16;
        public const int WM_MOUSEMOVE = 0x0200;
        public const int WM_SYSCOMMAND = 0x0112;

        public const int HTCLIENT = 1;
        public const int HTCAPTION = 2;
        public const int HTMINBUTTON = 8;
        public const int HTMAXBUTTON = 9;
        public const int HTLEFT = 10;
        public const int HTRIGHT = 11;
        public const int HTTOP = 12;
        public const int HTTOPLEFT = 13;
        public const int HTTOPRIGHT = 14;
        public const int HTBOTTOM = 15;
        public const int HTBOTTOMLEFT = 16;
        public const int HTBOTTOMRIGHT = 17;
        public const int HTCLOSE = 20;

        public const uint MOD_ALT = 0x0001;
        public const uint MOD_CONTROL = 0x0002;
        public const uint MOD_SHIFT = 0x0004;
        public const uint MOD_WIN = 0x0008;

        public const int SW_HIDE = 0;
        public const int SW_SHOWNORMAL = 1;
        public const int SW_SHOW = 5;
        public const int SW_RESTORE = 9;

        public const int DWMWA_USE_IMMERSIVE_DARK_MODE = 20;
        public const int DWMWA_WINDOW_CORNER_PREFERENCE = 33;
        public const int DWMWA_BORDER_COLOR = 34;
        public const int DWMWCP_DEFAULT = 0;
        public const int DWMWCP_DONOTROUND = 1;
        public const int DWMWCP_ROUND = 2;
        public const int DWMWCP_ROUNDSMALL = 3;
        public static readonly IntPtr DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2 = new IntPtr(-4);

        private static string lastHotkeyError = "";
        public static string LastHotkeyError { get { return lastHotkeyError; } }

        [DllImport("user32.dll", SetLastError = true)]
        public static extern bool RegisterHotKey(IntPtr hWnd, int id, uint fsModifiers, uint vk);

        [DllImport("user32.dll", SetLastError = true)]
        public static extern bool UnregisterHotKey(IntPtr hWnd, int id);

        [DllImport("user32.dll", EntryPoint = "SetProcessDpiAwarenessContext", SetLastError = true)]
        private static extern bool SetProcessDpiAwarenessContextNative(IntPtr value);

        [DllImport("user32.dll", EntryPoint = "GetDpiForWindow", SetLastError = true)]
        private static extern uint GetDpiForWindowNative(IntPtr hWnd);

        [DllImport("dwmapi.dll", EntryPoint = "DwmSetWindowAttribute")]
        private static extern int DwmSetWindowAttributeNative(IntPtr hwnd, int attribute, ref int value, int size);

        [DllImport("dwmapi.dll", EntryPoint = "DwmExtendFrameIntoClientArea")]
        private static extern int DwmExtendFrameIntoClientAreaNative(IntPtr hwnd, ref Margins margins);

        [DllImport("user32.dll", CharSet = CharSet.Unicode)]
        public static extern IntPtr SendMessage(IntPtr hWnd, uint msg, IntPtr wParam, IntPtr lParam);

        [DllImport("user32.dll", SetLastError = true)]
        [return: MarshalAs(UnmanagedType.Bool)]
        public static extern bool ReleaseCapture();

        [DllImport("user32.dll", SetLastError = true)]
        [return: MarshalAs(UnmanagedType.Bool)]
        public static extern bool ShowWindow(IntPtr hWnd, int nCmdShow);

        [DllImport("user32.dll", SetLastError = true)]
        [return: MarshalAs(UnmanagedType.Bool)]
        public static extern bool SetForegroundWindow(IntPtr hWnd);
        [DllImport("user32.dll")] public static extern bool IsZoomed(IntPtr hWnd);
        [DllImport("user32.dll")] public static extern int GetSystemMetrics(int nIndex);
        [DllImport("user32.dll", SetLastError = true)] public static extern bool SetWindowPos(IntPtr hWnd, IntPtr hWndInsertAfter, int X, int Y, int cx, int cy, uint flags);
        [DllImport("user32.dll")] public static extern bool DestroyIcon(IntPtr hIcon);
        [DllImport("user32.dll")] public static extern bool TrackMouseEvent(ref TRACKMOUSEEVENT value);

        [StructLayout(LayoutKind.Sequential)]
        public struct Margins
        {
            public int left;
            public int right;
            public int top;
            public int bottom;

            public Margins(int left, int right, int top, int bottom)
            {
                this.left = left;
                this.right = right;
                this.top = top;
                this.bottom = bottom;
            }
        }
        [StructLayout(LayoutKind.Sequential)] public struct RECT { public int left, top, right, bottom; }
        [StructLayout(LayoutKind.Sequential)] public struct NCCALCSIZE_PARAMS { public RECT rgrc0, rgrc1, rgrc2; public IntPtr lppos; }
        [StructLayout(LayoutKind.Sequential)] public struct TRACKMOUSEEVENT { public uint cbSize, dwFlags; public IntPtr hwndTrack; public uint dwHoverTime; }

        public static bool TrySetProcessDpiAwarenessContext()
        {
            if (Environment.OSVersion.Version.Major < 10) return false;
            try
            {
                return SetProcessDpiAwarenessContextNative(DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2);
            }
            catch (EntryPointNotFoundException)
            {
                return false;
            }
            catch (DllNotFoundException)
            {
                return false;
            }
        }

        public static uint GetDpiForWindow(IntPtr hWnd)
        {
            if (hWnd == IntPtr.Zero || Environment.OSVersion.Version.Major < 10) return 96U;
            try
            {
                uint dpi = GetDpiForWindowNative(hWnd);
                return dpi == 0U ? 96U : dpi;
            }
            catch (EntryPointNotFoundException)
            {
                return 96U;
            }
            catch (DllNotFoundException)
            {
                return 96U;
            }
        }

        public static bool SetDwmWindowAttribute(IntPtr hWnd, int attribute, int value)
        {
            try
            {
                return DwmSetWindowAttributeNative(hWnd, attribute, ref value, sizeof(int)) == 0;
            }
            catch (DllNotFoundException)
            {
                return false;
            }
        }

        public static bool TrySetDwmImmersiveDarkMode(IntPtr hWnd, bool enabled)
        {
            int value = enabled ? 1 : 0;
            if (SetDwmWindowAttribute(hWnd, 20, value)) return true;
            return SetDwmWindowAttribute(hWnd, 19, value);
        }
        public static bool TrySetDwmBorderColor(IntPtr hWnd, Color color) { return SetDwmWindowAttribute(hWnd, DWMWA_BORDER_COLOR, color.R | (color.G << 8) | (color.B << 16)); }

        public static bool ExtendFrameIntoClientArea(IntPtr hWnd, Margins margins)
        {
            try
            {
                return DwmExtendFrameIntoClientAreaNative(hWnd, ref margins) == 0;
            }
            catch (DllNotFoundException)
            {
                return false;
            }
        }

        public static Point GetPointFromLParam(IntPtr lParam)
        {
            long value = lParam.ToInt64();
            int x = (short)(value & 0xFFFFL);
            int y = (short)((value >> 16) & 0xFFFFL);
            return new Point(x, y);
        }

        public static bool TryParseHotkey(string text, out uint modifiers, out uint vk)
        {
            string error;
            bool ok = TryParseHotkey(text, out modifiers, out vk, out error);
            lastHotkeyError = error;
            return ok;
        }

        public static bool TryParseHotkey(string text, out uint modifiers, out uint vk, out string error)
        {
            modifiers = 0U;
            vk = 0U;
            error = "";
            if (String.IsNullOrWhiteSpace(text))
            {
                error = "Hotkey is empty.";
                return false;
            }

            string[] parts = text.Split(new char[] { '+' }, StringSplitOptions.None);
            if (parts.Length < 2)
            {
                error = "Hotkey must contain at least one modifier and one key.";
                return false;
            }

            bool keySeen = false;
            for (int i = 0; i < parts.Length; i++)
            {
                string token = parts[i].Trim();
                if (token.Length == 0)
                {
                    error = "Hotkey contains an empty token.";
                    return false;
                }
                string upper = token.ToUpperInvariant();
                uint modifier;
                if (TryGetModifier(upper, out modifier))
                {
                    if ((modifiers & modifier) != 0U)
                    {
                        error = "Hotkey repeats a modifier: " + token;
                        return false;
                    }
                    modifiers |= modifier;
                    continue;
                }
                if (keySeen || i != parts.Length - 1)
                {
                    error = "Hotkey must contain exactly one final key.";
                    return false;
                }
                if (!TryGetVirtualKey(upper, out vk))
                {
                    error = "Unsupported hotkey key: " + token;
                    return false;
                }
                keySeen = true;
            }
            if (modifiers == 0U || !keySeen)
            {
                error = "Hotkey requires a modifier and a final key.";
                return false;
            }
            return true;
        }

        private static bool TryGetModifier(string token, out uint value)
        {
            value = 0U;
            if (token == "ALT") value = MOD_ALT;
            else if (token == "CTRL" || token == "CONTROL") value = MOD_CONTROL;
            else if (token == "SHIFT") value = MOD_SHIFT;
            else if (token == "WIN" || token == "WINDOWS" || token == "META") value = MOD_WIN;
            return value != 0U;
        }

        private static bool TryGetVirtualKey(string token, out uint value)
        {
            value = 0U;
            if (token.Length == 1 && token[0] >= 'A' && token[0] <= 'Z')
            {
                value = token[0];
                return true;
            }
            if (token.Length == 1 && token[0] >= '0' && token[0] <= '9')
            {
                value = token[0];
                return true;
            }
            if (token.Length > 1 && token[0] == 'F')
            {
                int functionNumber;
                if (Int32.TryParse(token.Substring(1), out functionNumber) && functionNumber >= 1 && functionNumber <= 24)
                {
                    value = (uint)(0x70 + functionNumber - 1);
                    return true;
                }
            }
            if (token == "SPACE") value = 0x20;
            else if (token == "ENTER" || token == "RETURN") value = 0x0D;
            else if (token == "ESC" || token == "ESCAPE") value = 0x1B;
            else if (token == "TAB") value = 0x09;
            else if (token == "LEFT") value = 0x25;
            else if (token == "UP") value = 0x26;
            else if (token == "RIGHT") value = 0x27;
            else if (token == "DOWN") value = 0x28;
            else if (token == "HOME") value = 0x24;
            else if (token == "END") value = 0x23;
            else if (token == "INSERT") value = 0x2D;
            else if (token == "DELETE" || token == "DEL") value = 0x2E;
            return value != 0U;
        }
    }
}
