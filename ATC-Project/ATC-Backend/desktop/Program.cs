using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Net;
using System.Net.Http;
using System.Net.NetworkInformation;
using System.Net.Sockets;
using System.Security.Cryptography;
using System.Text;
using System.Threading;
using System.Threading.Tasks;
using System.Windows.Forms;

namespace AmbientTravelCompanionLauncher
{
    internal static class Program
    {
        private static readonly HttpClient Http = new HttpClient { Timeout = TimeSpan.FromSeconds(4) };
        private static Process _nodeProcess;
        private static Process _mlProcess;
        private static string _logFile;
        private static int _apiPort = 3002;
        private static int _mlPort = 8001;
        private static string _portalUrl = "http://127.0.0.1:3002";

        [STAThread]
        private static int Main(string[] args)
        {
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);

            bool verifyOnly = false;
            bool runPrediction = false;
            string explicitMode = null;
            foreach (string arg in args)
            {
                if (string.Equals(arg, "--verify", StringComparison.OrdinalIgnoreCase)) verifyOnly = true;
                if (string.Equals(arg, "--predict", StringComparison.OrdinalIgnoreCase)) runPrediction = true;
                if (string.Equals(arg, "--customer", StringComparison.OrdinalIgnoreCase) || string.Equals(arg, "--mode=customer", StringComparison.OrdinalIgnoreCase)) explicitMode = "customer";
                if (string.Equals(arg, "--admin", StringComparison.OrdinalIgnoreCase) || string.Equals(arg, "--mode=admin", StringComparison.OrdinalIgnoreCase)) explicitMode = "admin";
            }

            string exeName = Path.GetFileNameWithoutExtension(Application.ExecutablePath) ?? string.Empty;
            string portalMode = explicitMode ?? (exeName.IndexOf("Customer", StringComparison.OrdinalIgnoreCase) >= 0 ? "customer" : "admin");
            bool isCustomerMode = string.Equals(portalMode, "customer", StringComparison.OrdinalIgnoreCase);
            string portalFolder = isCustomerMode ? "customer-portal" : "admin-portal";

            string preferredAppData = Environment.GetEnvironmentVariable("ATC_APPDATA_DIR");
            if (string.IsNullOrWhiteSpace(preferredAppData))
            {
                preferredAppData = Path.Combine(
                    Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
                    "AmbientTravelCompanion");
            }
            string appDataRoot = preferredAppData;
            string dataDir = Path.Combine(appDataRoot, "data");
            string logDir = Path.Combine(appDataRoot, "logs");
            try
            {
                Directory.CreateDirectory(dataDir);
                Directory.CreateDirectory(logDir);
            }
            catch
            {
                appDataRoot = Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "data", "app-runtime");
                dataDir = Path.Combine(appDataRoot, "data");
                logDir = Path.Combine(appDataRoot, "logs");
                Directory.CreateDirectory(dataDir);
                Directory.CreateDirectory(logDir);
            }
            _logFile = Path.Combine(logDir, "launcher-" + portalMode + ".log");

            string portStateFile = Path.Combine(appDataRoot, "active-" + portalMode + "-url.txt");

            Mutex instanceMutex = null;
            if (!verifyOnly)
            {
                bool createdNew;
                instanceMutex = new Mutex(true, @"Local\AmbientTravelCompanion_" + portalMode + "_SingleInstance", out createdNew);
                if (!createdNew)
                {
                    if (File.Exists(portStateFile))
                    {
                        string existingUrl = File.ReadAllText(portStateFile).Trim();
                        if (!string.IsNullOrWhiteSpace(existingUrl) && IsUrlHealthy(existingUrl + "/api/health"))
                        {
                            OpenBrowserSafe(existingUrl + (isCustomerMode ? "/" : "/login"));
                            return 0;
                        }
                    }
                    MessageBox.Show(
                        "ATC (" + portalFolder + ") is already starting or running.\nCheck logs at:\n" + logDir,
                        "ATC — Already Running",
                        MessageBoxButtons.OK,
                        MessageBoxIcon.Information);
                    return 0;
                }
            }

            try
            {
                string repoRoot = LocateRepoRoot();
                if (repoRoot == null)
                {
                    ShowFatalError(
                        "Cannot locate ATC-Project root directory containing ATC-Backend\\server\\dist\\index.js.",
                        logDir);
                    return 1;
                }

                string serverEntry = Path.Combine(repoRoot, "ATC-Backend", "server", "dist", "index.js");
                if (!File.Exists(serverEntry)) serverEntry = Path.Combine(repoRoot, "apps", "server", "dist", "index.js");

                string sepPortalName = isCustomerMode ? "ATC-Customer-Website" : "ATC-Admin-Website";
                string portalDist = Path.Combine(repoRoot, sepPortalName, "dist");
                if (!Directory.Exists(portalDist)) portalDist = Path.Combine(repoRoot, "apps", portalFolder, "dist");
                string portalIndex = Path.Combine(portalDist, "index.html");

                if (!File.Exists(serverEntry) || !File.Exists(portalIndex))
                {
                    ShowFatalError(
                        "Production build artifacts are missing.\nMissing: " +
                        (!File.Exists(serverEntry) ? serverEntry : portalIndex) +
                        "\nRun 'npm run build' in ATC-Backend and " + sepPortalName + " first.",
                        logDir);
                    return 1;
                }

                string nodeExe = LocateNodeExecutable();
                if (nodeExe == null)
                {
                    ShowFatalError(
                        "Node.js runtime (node.exe) was not found.\nInstall Node.js 22 LTS from https://nodejs.org and re-launch.",
                        logDir);
                    return 1;
                }

                string mlDir = Path.Combine(repoRoot, "ATC-Backend", "ml-service");
                if (!Directory.Exists(mlDir)) mlDir = Path.Combine(repoRoot, "apps", "ml-service");
                string pythonExe = Path.Combine(mlDir, ".venv", "Scripts", "python.exe");
                if (!File.Exists(pythonExe))
                {
                    pythonExe = LocateFromPath("python.exe");
                }

                string dbPath = Environment.GetEnvironmentVariable("DATABASE_URL");
                if (string.IsNullOrWhiteSpace(dbPath))
                {
                    string projDb = Path.Combine(repoRoot, "ATC-Backend", "database", "atc.db");
                    dbPath = File.Exists(projDb) ? projDb : Path.Combine(dataDir, "atc.db");
                }

                Dictionary<string, string> runtimeSecrets = EnsureRuntimeSecrets(appDataRoot);

                _apiPort = SelectAvailablePort(
                    isCustomerMode
                        ? new[] { 3003, 3006, 3011, 3101, 3106, 3111 }
                        : new[] { 3002, 3005, 3010, 3100, 3105, 3110 });
                _mlPort = SelectAvailablePort(new[] { 8001, 8011, 8012, 8015, 8020 });
                _portalUrl = "http://127.0.0.1:" + _apiPort;

                Log("Starting ATC launcher | Mode=" + portalMode + " | Repo=" + repoRoot + " | DB=" + dbPath + " | Portal=" + _portalUrl);

                if (!string.IsNullOrWhiteSpace(pythonExe) && File.Exists(Path.Combine(mlDir, "main.py")))
                {
                    StartMlService(pythonExe, mlDir, _mlPort);
                    if (!WaitForHealth("http://127.0.0.1:" + _mlPort + "/health", "\"status\"", TimeSpan.FromSeconds(15)))
                    {
                        Log("Warning: Python ML service failed health check on port " + _mlPort + ". Backend will use fallback.");
                    }
                    else
                    {
                        Log("ML service healthy on port " + _mlPort);
                    }
                }
                else
                {
                    Log("Python runtime unavailable; skipping local ML service startup.");
                }

                StartBackendServer(nodeExe, repoRoot, serverEntry, portalDist, portalMode, dbPath, _apiPort, _mlPort, runtimeSecrets);

                bool apiReady = WaitForHealth(_portalUrl + "/api/health", "\"healthy\"", TimeSpan.FromSeconds(25));
                bool setupCheck = isCustomerMode || (apiReady && WaitForHealth(_portalUrl + "/api/auth/setup-status", "\"needsInitialAdmin\"", TimeSpan.FromSeconds(5)));
                bool uiReady = apiReady && WaitForHtmlRoot(_portalUrl + (isCustomerMode ? "/" : "/login"), TimeSpan.FromSeconds(10));

                if (!apiReady || !uiReady || !setupCheck)
                {
                    StopProcesses();
                    ShowFatalError(
                        "ATC (" + portalFolder + ") failed readiness check on " + _portalUrl +
                        (apiReady ? " (API up, frontend HTML check missing)" : " (API /api/health timed out)") +
                        ".\nCheck logs in: " + logDir,
                        logDir);
                    return 1;
                }

                try { File.WriteAllText(portStateFile, _portalUrl); } catch { }
                Log("Backend API and " + portalFolder + " verified ready at " + _portalUrl);

                if (runPrediction)
                {
                    string pred = TriggerQuickPrediction(_portalUrl);
                    Log("ML verify prediction response: " + pred);
                }

                if (verifyOnly)
                {
                    Log("Verification mode succeeded (--verify) for " + portalMode + ". Shutting down child processes cleanly.");
                    StopProcesses();
                    return 0;
                }

                string entryUrl = _portalUrl + (isCustomerMode ? "/" : "/login");
                OpenBrowserSafe(entryUrl);
                RunTrayControlForm(portalMode, entryUrl, logDir);
                return 0;
            }
            catch (Exception ex)
            {
                Log("Unhandled launcher exception: " + ex);
                StopProcesses();
                if (!verifyOnly)
                {
                    ShowFatalError("Unexpected error launching ATC:\n" + ex.Message, logDir);
                }
                return 1;
            }
            finally
            {
                StopProcesses();
                try { if (File.Exists(portStateFile)) File.Delete(portStateFile); } catch { }
                if (instanceMutex != null)
                {
                    try { instanceMutex.ReleaseMutex(); } catch { }
                    instanceMutex.Dispose();
                }
            }
        }

        private static string LocateRepoRoot()
        {
            var candidates = new List<string>
            {
                AppDomain.CurrentDomain.BaseDirectory,
                Environment.CurrentDirectory
            };
            foreach (string start in candidates)
            {
                DirectoryInfo dir = new DirectoryInfo(start);
                while (dir != null)
                {
                    string sepServerJs = Path.Combine(dir.FullName, "ATC-Backend", "server", "dist", "index.js");
                    if (File.Exists(sepServerJs))
                    {
                        return dir.FullName;
                    }
                    string nestedProj = Path.Combine(dir.FullName, "ATC-Project");
                    if (File.Exists(Path.Combine(nestedProj, "ATC-Backend", "server", "dist", "index.js")))
                    {
                        return nestedProj;
                    }
                    string serverJs = Path.Combine(dir.FullName, "apps", "server", "dist", "index.js");
                    string pkgJson = Path.Combine(dir.FullName, "package.json");
                    if (File.Exists(serverJs) && File.Exists(pkgJson))
                    {
                        return dir.FullName;
                    }
                    dir = dir.Parent;
                }
            }
            return null;
        }

        private static string LocateNodeExecutable()
        {
            string[] fixedPaths =
            {
                Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles), "nodejs", "node.exe"),
                Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Programs", "nodejs", "node.exe"),
                Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86), "nodejs", "node.exe")
            };
            foreach (string p in fixedPaths)
            {
                if (!string.IsNullOrWhiteSpace(p) && File.Exists(p)) return p;
            }
            return LocateFromPath("node.exe");
        }

        private static string LocateFromPath(string fileName)
        {
            string pathEnv = Environment.GetEnvironmentVariable("PATH") ?? string.Empty;
            foreach (string segment in pathEnv.Split(Path.PathSeparator))
            {
                try
                {
                    string trimmed = segment.Trim().Trim('"');
                    if (string.IsNullOrWhiteSpace(trimmed)) continue;
                    string full = Path.Combine(trimmed, fileName);
                    if (File.Exists(full)) return full;
                }
                catch { }
            }
            return null;
        }

        private static int SelectAvailablePort(int[] preferredPorts)
        {
            foreach (int p in preferredPorts)
            {
                if (IsPortFree(p)) return p;
            }
            TcpListener probe = new TcpListener(IPAddress.Loopback, 0);
            probe.Start();
            int assigned = ((IPEndPoint)probe.LocalEndpoint).Port;
            probe.Stop();
            return assigned;
        }

        private static bool IsPortFree(int port)
        {
            try
            {
                IPGlobalProperties props = IPGlobalProperties.GetIPGlobalProperties();
                foreach (IPEndPoint ep in props.GetActiveTcpListeners())
                {
                    if (ep.Port == port) return false;
                }
                TcpListener l = new TcpListener(IPAddress.Loopback, port);
                l.Start();
                l.Stop();
                return true;
            }
            catch
            {
                return false;
            }
        }

        private static void StartMlService(string pythonExe, string mlDir, int mlPort)
        {
            var psi = new ProcessStartInfo
            {
                FileName = pythonExe,
                Arguments = "-m uvicorn main:app --host 127.0.0.1 --port " + mlPort,
                WorkingDirectory = mlDir,
                UseShellExecute = false,
                CreateNoWindow = true,
                RedirectStandardOutput = true,
                RedirectStandardError = true
            };
            psi.Environment["PYTHONUNBUFFERED"] = "1";
            _mlProcess = new Process { StartInfo = psi };
            _mlProcess.OutputDataReceived += (s, e) => { if (!string.IsNullOrEmpty(e.Data)) Log("[ML] " + e.Data); };
            _mlProcess.ErrorDataReceived += (s, e) => { if (!string.IsNullOrEmpty(e.Data)) Log("[ML] " + e.Data); };
            _mlProcess.Start();
            _mlProcess.BeginOutputReadLine();
            _mlProcess.BeginErrorReadLine();
        }

        private static Dictionary<string, string> EnsureRuntimeSecrets(string appDataRoot)
        {
            var secrets = new Dictionary<string, string>(StringComparer.Ordinal);
            string[] keys = { "JWT_SECRET", "ATC_DATA_ENCRYPTION_KEY", "AUDIT_SIGNING_SECRET", "WEBHOOK_SIGNING_SECRET" };
            string secretsFile = Path.Combine(appDataRoot, "runtime-secrets.env");

            if (File.Exists(secretsFile))
            {
                foreach (string line in File.ReadAllLines(secretsFile))
                {
                    int idx = line.IndexOf('=');
                    if (idx > 0)
                    {
                        string k = line.Substring(0, idx).Trim();
                        string v = line.Substring(idx + 1).Trim();
                        if (!string.IsNullOrEmpty(v)) secrets[k] = v;
                    }
                }
            }

            bool dirty = false;
            using (var rng = RandomNumberGenerator.Create())
            {
                foreach (string k in keys)
                {
                    string fromEnv = Environment.GetEnvironmentVariable(k);
                    if (!string.IsNullOrWhiteSpace(fromEnv))
                    {
                        secrets[k] = fromEnv.Trim();
                        continue;
                    }
                    if (!secrets.ContainsKey(k) || secrets[k].Length < 24)
                    {
                        byte[] bytes = new byte[32];
                        rng.GetBytes(bytes);
                        secrets[k] = Convert.ToBase64String(bytes);
                        dirty = true;
                    }
                }
            }

            if (dirty)
            {
                var sb = new StringBuilder();
                foreach (var kv in secrets)
                {
                    sb.AppendLine(kv.Key + "=" + kv.Value);
                }
                File.WriteAllText(secretsFile, sb.ToString());
            }
            return secrets;
        }

        private static void StartBackendServer(
            string nodeExe,
            string repoRoot,
            string serverEntry,
            string portalDist,
            string portalMode,
            string dbPath,
            int apiPort,
            int mlPort,
            Dictionary<string, string> runtimeSecrets)
        {
            var psi = new ProcessStartInfo
            {
                FileName = nodeExe,
                Arguments = "\"" + serverEntry + "\"",
                WorkingDirectory = repoRoot,
                UseShellExecute = false,
                CreateNoWindow = true,
                RedirectStandardOutput = true,
                RedirectStandardError = true
            };
            psi.Environment["PORT"] = apiPort.ToString();
            psi.Environment["HOST"] = "127.0.0.1";
            psi.Environment["NODE_ENV"] = "production";
            psi.Environment["DATABASE_URL"] = dbPath;
            psi.Environment["PORTAL_DIST_DIR"] = portalDist;
            psi.Environment["DASHBOARD_DIST_DIR"] = portalDist;
            psi.Environment["ATC_PORTAL_MODE"] = portalMode;
            psi.Environment["ML_SERVICE_URL"] = "http://127.0.0.1:" + mlPort;
            foreach (var kv in runtimeSecrets)
            {
                psi.Environment[kv.Key] = kv.Value;
            }

            _nodeProcess = new Process { StartInfo = psi };
            _nodeProcess.OutputDataReceived += (s, e) => { if (!string.IsNullOrEmpty(e.Data)) Log("[SERVER] " + e.Data); };
            _nodeProcess.ErrorDataReceived += (s, e) => { if (!string.IsNullOrEmpty(e.Data)) Log("[SERVER-ERR] " + e.Data); };
            _nodeProcess.Start();
            _nodeProcess.BeginOutputReadLine();
            _nodeProcess.BeginErrorReadLine();
        }

        private static bool IsUrlHealthy(string url)
        {
            try
            {
                string body = Http.GetStringAsync(url).GetAwaiter().GetResult();
                return body.Contains("\"healthy\"") || body.Contains("\"ok\"");
            }
            catch
            {
                return false;
            }
        }

        private static bool WaitForHealth(string url, string expectedFragment, TimeSpan timeout)
        {
            Stopwatch sw = Stopwatch.StartNew();
            while (sw.Elapsed < timeout)
            {
                try
                {
                    HttpResponseMessage resp = Http.GetAsync(url).GetAwaiter().GetResult();
                    if (resp.IsSuccessStatusCode)
                    {
                        string content = resp.Content.ReadAsStringAsync().GetAwaiter().GetResult();
                        if (string.IsNullOrEmpty(expectedFragment) || content.Contains(expectedFragment))
                        {
                            return true;
                        }
                    }
                }
                catch { }
                Thread.Sleep(500);
            }
            return false;
        }

        private static bool WaitForHtmlRoot(string url, TimeSpan timeout)
        {
            Stopwatch sw = Stopwatch.StartNew();
            while (sw.Elapsed < timeout)
            {
                try
                {
                    HttpResponseMessage resp = Http.GetAsync(url).GetAwaiter().GetResult();
                    if (resp.IsSuccessStatusCode)
                    {
                        string html = resp.Content.ReadAsStringAsync().GetAwaiter().GetResult();
                        if (html.IndexOf("<!doctype html", StringComparison.OrdinalIgnoreCase) >= 0 ||
                            html.IndexOf("<div id=\"root\"", StringComparison.OrdinalIgnoreCase) >= 0)
                        {
                            return true;
                        }
                    }
                }
                catch { }
                Thread.Sleep(400);
            }
            return false;
        }

        private static string TriggerQuickPrediction(string baseUrl)
        {
            try
            {
                var payload = new StringContent(
                    "{\"estimated_arrival_minutes_from_now\":120,\"deadline_minutes_from_now\":140,\"delay_minutes\":90,\"is_domestic\":true}",
                    Encoding.UTF8,
                    "application/json");
                HttpResponseMessage resp = Http.PostAsync(baseUrl + "/api/ml/predict-arrival", payload).GetAwaiter().GetResult();
                return resp.Content.ReadAsStringAsync().GetAwaiter().GetResult();
            }
            catch (Exception ex)
            {
                return "error: " + ex.Message;
            }
        }

        private static void OpenBrowserSafe(string url)
        {
            try
            {
                Process.Start(new ProcessStartInfo(url) { UseShellExecute = true });
            }
            catch (Exception ex)
            {
                Log("Browser launch failed (" + url + "): " + ex.Message);
                MessageBox.Show(
                    "ATC Portal is live, but Windows could not launch the default browser automatically.\n\nOpen this URL manually:\n" + url,
                    "Open ATC Portal",
                    MessageBoxButtons.OK,
                    MessageBoxIcon.Information);
            }
        }

        private static void RunTrayControlForm(string portalMode, string entryUrl, string logDir)
        {
            string modeTitle = string.Equals(portalMode, "customer", StringComparison.OrdinalIgnoreCase)
                ? "ATC — Customer Travel Website"
                : "ATC — Admin Operations Portal";
            var form = new Form
            {
                Text = modeTitle,
                Size = new Size(520, 260),
                StartPosition = FormStartPosition.CenterScreen,
                FormBorderStyle = FormBorderStyle.FixedDialog,
                MaximizeBox = false,
                BackColor = Color.FromArgb(48, 43, 54),
                ForeColor = Color.White
            };

            var title = new Label
            {
                Text = modeTitle,
                Font = new Font("Segoe UI", 10.5f, FontStyle.Bold),
                Location = new Point(20, 18),
                Size = new Size(465, 26),
                ForeColor = Color.FromArgb(255, 188, 18)
            };

            var status = new Label
            {
                Text = "Website Live: " + entryUrl +
                       "\nBackend Port: " + _apiPort + "  |  ML Service Port: " + _mlPort +
                       "\nLogs: " + logDir,
                Font = new Font("Segoe UI", 9f),
                Location = new Point(20, 52),
                Size = new Size(465, 68),
                ForeColor = Color.FromArgb(244, 232, 252)
            };

            var openBtn = new Button
            {
                Text = "Open Website",
                Location = new Point(20, 140),
                Size = new Size(150, 38),
                BackColor = Color.FromArgb(118, 33, 151),
                ForeColor = Color.White,
                FlatStyle = FlatStyle.Flat
            };
            openBtn.Click += (s, e) => OpenBrowserSafe(entryUrl);

            var logsBtn = new Button
            {
                Text = "Open Logs",
                Location = new Point(185, 140),
                Size = new Size(125, 38),
                BackColor = Color.FromArgb(51, 65, 85),
                ForeColor = Color.White,
                FlatStyle = FlatStyle.Flat
            };
            logsBtn.Click += (s, e) => OpenBrowserSafe(logDir);

            var stopBtn = new Button
            {
                Text = "Stop Services & Exit",
                Location = new Point(325, 140),
                Size = new Size(160, 38),
                BackColor = Color.FromArgb(225, 29, 72),
                ForeColor = Color.White,
                FlatStyle = FlatStyle.Flat
            };
            stopBtn.Click += (s, e) => form.Close();

            form.Controls.Add(title);
            form.Controls.Add(status);
            form.Controls.Add(openBtn);
            form.Controls.Add(logsBtn);
            form.Controls.Add(stopBtn);
            form.FormClosing += (s, e) => StopProcesses();

            Application.Run(form);
        }

        private static void StopProcesses()
        {
            KillTree(_nodeProcess);
            KillTree(_mlProcess);
            _nodeProcess = null;
            _mlProcess = null;
        }

        private static void KillTree(Process p)
        {
            if (p == null) return;
            try
            {
                if (!p.HasExited)
                {
                    Process tk = Process.Start(new ProcessStartInfo
                    {
                        FileName = "taskkill.exe",
                        Arguments = "/PID " + p.Id + " /T /F",
                        UseShellExecute = false,
                        CreateNoWindow = true
                    });
                    if (tk != null) tk.WaitForExit(3000);
                }
            }
            catch { }
        }

        private static void ShowFatalError(string message, string logDir)
        {
            Log("FATAL: " + message);
            MessageBox.Show(
                message + "\n\nDiagnostics log folder:\n" + logDir,
                "ATC Launcher Error",
                MessageBoxButtons.OK,
                MessageBoxIcon.Error);
        }

        private static void Log(string msg)
        {
            try
            {
                if (!string.IsNullOrEmpty(_logFile))
                {
                    File.AppendAllText(_logFile, DateTime.Now.ToString("s") + " " + msg + Environment.NewLine);
                }
            }
            catch { }
        }
    }
}
