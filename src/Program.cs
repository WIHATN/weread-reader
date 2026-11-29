using System;
using System.Collections.Generic;
using System.IO;
using System.Threading.Tasks;
using System.Windows.Forms;

namespace WeReadReader
{
    public sealed class AppLaunchOptions
    {
        public string Url;
        public string UserDataDir;
        public bool Ephemeral;
        public string ProbeScript;
        public string ProbeOutput;
        public int ProbeWaitMs;
        public string Screenshot;

        public static AppLaunchOptions Parse(string[] args)
        {
            AppLaunchOptions o = new AppLaunchOptions();
            o.ProbeWaitMs = 500;
            for (int i = 0; i < args.Length; i++)
            {
                string a = args[i];
                if (a == "--ephemeral") o.Ephemeral = true;
                else if (a == "--url") o.Url = RequireValue(args, ref i, a);
                else if (a == "--user-data-dir") o.UserDataDir = RequireValue(args, ref i, a);
                else if (a == "--probe-script" || a == "--test-script") o.ProbeScript = RequireValue(args, ref i, a);
                else if (a == "--probe-output" || a == "--test-output") o.ProbeOutput = RequireValue(args, ref i, a);
                else if (a == "--probe-wait-ms")
                {
                    int ms;
                    if (!Int32.TryParse(RequireValue(args, ref i, a), out ms) || ms < 0) throw new ArgumentException("Invalid probe wait milliseconds.");
                    o.ProbeWaitMs = ms;
                }
                else if (a == "--screenshot") o.Screenshot = RequireValue(args, ref i, a);
                else throw new ArgumentException("Unknown argument: " + a);
            }
            return o;
        }

        private static string RequireValue(string[] args, ref int index, string option)
        {
            if (index + 1 >= args.Length) throw new ArgumentException(option + " requires a value.");
            index++;
            return args[index];
        }
    }

    internal static class Program
    {
        [STAThread]
        private static void Main(string[] args)
        {
            try
            {
                Win32Interop.TrySetProcessDpiAwarenessContext();
                Application.EnableVisualStyles();
                Application.SetCompatibleTextRenderingDefault(false);
                AppLaunchOptions options = AppLaunchOptions.Parse(args);
                string exeDir = AppDomain.CurrentDomain.BaseDirectory;
                HostWebBridge.ValidateWebAssets(exeDir);
                HostWebBridge bridge = new HostWebBridge(options.UserDataDir, options.Ephemeral);
                NativeShellHost host = new NativeShellHost(bridge, options);
                Application.Run(host);
            }
            catch (Exception ex)
            {
                string message = ex.ToString();
                try { MessageBox.Show(message, "WeRead Reader", MessageBoxButtons.OK, MessageBoxIcon.Error); } catch { }
                Environment.ExitCode = 1;
            }
        }
    }
}
