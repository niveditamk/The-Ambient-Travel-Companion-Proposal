using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Net;
using System.Net.Http;
using System.Net.NetworkInformation;
using System.Net.Sockets;
using System.Text;
using System.Text.RegularExpressions;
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
            foreach (string arg in args)
            {
                if (string.Equals(arg, "--verify", StringComparison.OrdinalIgnoreCase)) verifyOnly = true;
                if (string.Equals(arg, "--predict", StringComparison.OrdinalIgnoreCase)) runPrediction = true;
            }

            string appDataRoot = Path.Combine(
                Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
                "AmbientTravelCompanion");
            string dataDir = Path.Combine(appDataRoot, "data");
            string logDir = Path.Combine(appDataRoot, "logs");
            Directory.CreateDirectory(dataDir);
            Directory.CreateDirectory(logDir);
            _logFile = Path.Combine(logDir, "launcher.log");

            string portStateFile = Path.Combine(appDataRoot, "active-url.txt");

            Mutex instanceMutex = null;
            if (!verifyOnly)
            {
                bool createdNew;
                instanceMutex = new Mutex(true, @"Local\AmbientTravelCompanion_Portal_SingleInstance", out createdNew);
                if (!createdNew)
                {
                    if (File.Exists(portStateFile))
                    {
                        string existingUrl = File.ReadAllText(portStateFile).Trim();
                        if (!string.IsNullOrWhiteSpace(existingUrl) && IsUrlHealthy(existingUrl + "/api/health"))
                        {
                            OpenBrowserSafe(existingUrl);
                            return 0;
                        }
                    }
                    MessageBox.Show(
                        "Ambient Travel Companion is already starting or running.\nCheck the system tray or inspect logs at:\n" + logDir,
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
                        "Cannot locate ATC installation directory.\nExpected 'apps\\server\\dist\\index.js' and 'apps\\dashboard\\dist\\index.html'.",
                        logDir);
                    return 1;
                }

                string serverEntry = Path.Combine(repoRoot, "apps", "server", "dist", "index.js");
                string dashboardDist = Path.Combine(repoRoot, "apps", "dashboard", "dist");
                string dashboardIndex = Path.Combine(dashboardDist, "index.html");

                if (!File.Exists(serverEntry) || !File.Exists(dashboardIndex))
                {
                    ShowFatalError(
                        "Production build artifacts are missing.\nMissing: " +
                        (!File.Exists(serverEntry) ? serverEntry : dashboardIndex) +
                        "\nRun 'npm run build' in the project root first.",
                        logDir);
                    return 1;
                }

                string nodeExe = LocateNodeExecutable();
                if (nodeExe == null)
                {
                    ShowFatalError(
                        "Node.js runtime (node.exe) was not found.\nInstall Node.js 22 LTS from https://nodejs.org and re-launch ATC.exe.",
                        logDir);
                    return 1;
                }

                string pythonExe = Path.Combine(repoRoot, "apps", "ml-service", ".venv", "Scripts", "python.exe");
                if (!File.Exists(pythonExe))
                {
                    pythonExe = LocateFromPath("python.exe");
                }

                // Stable SQLite path outside temp extraction dirs
                string dbPath = Environment.GetEnvironmentVariable("DATABASE_URL");
                if (string.IsNullOrWhiteSpace(dbPath))
                {
                    dbPath = Path.Combine(dataDir, "atc.db");
                    string seedDb = Path.Combine(repoRoot, "apps", "server", "data", "atc.db");
                    if (!File.Exists(dbPath) && File.Exists(seedDb))
                    {
                        try
                        {
                            File.Copy(seedDb, dbPath, false);
                            Log("Initialized persistent SQLite database from seeded workspace DB: " + dbPath);
                        }
                        catch (Exception copyEx)
                        {
                            Log("Warning copying seed DB (fresh DB will be auto-initialized): " + copyEx.Message);
                        }
                    }
                }

                _apiPort = SelectAvailablePort(new[] { 3002, 3005, 3010, 3001, 3100, 3105, 3110, 3120 });
                _mlPort = SelectAvailablePort(new[] { 8001, 8011, 8012, 8015, 8020 });
                _portalUrl = "http://127.0.0.1:" + _apiPort;

                Log("Starting ATC launcher | Repo=" + repoRoot + " | DB=" + dbPath + " | Portal=" + _portalUrl);

                // 1. Start ML service first (optional fallback warning if Python missing)
                if (!string.IsNullOrWhiteSpace(pythonExe) && File.Exists(Path.Combine(repoRoot, "apps", "ml-service", "main.py")))
                {
                    StartMlService(pythonExe, repoRoot, _mlPort);
                    if (!WaitForHealth("http://127.0.0.1:" + _mlPort + "/health", "\"status\"", TimeSpan.FromSeconds(15)))
                    {
                        Log("Warning: Python ML service failed health check on port " + _mlPort + ". Backend will use local calibration fallback where needed.");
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

                // 2. Start Node.js Fastify API + Dashboard static server
                StartBackendServer(nodeExe, repoRoot, serverEntry, dashboardDist, dbPath, _apiPort, _mlPort);

                // 3. Verify BOTH backend API health AND frontend HTML root before launching browser
                bool apiReady = WaitForHealth(_portalUrl + "/api/health", "\"healthy\"", TimeSpan.FromSeconds(25));
                bool uiReady = apiReady && WaitForHtmlRoot(_portalUrl + "/", TimeSpan.FromSeconds(10));

                if (!apiReady || !uiReady)
                {
                    StopProcesses();
                    ShowFatalError(
                        "ATC backend failed readiness check on " + _portalUrl +
                        (apiReady ? " (API up, frontend HTML missing)" : " (API /api/health timed out)") +
                        ".\nCheck logs in: " + logDir,
                        logDir);
                    return 1;
                }

                try { File.WriteAllText(portStateFile, _portalUrl); } catch { }
                Log("Backend API and React Dashboard verified ready at " + _portalUrl);

                if (runPrediction)
                {
                    string pred = TriggerQuickPrediction(_portalUrl);
                    Log("ML verify prediction response: " + pred);
                }

                if (verifyOnly)
                {
                    Log("Verification mode succeeded (--verify). Shutting down child processes cleanly.");
                    StopProcesses();
                    return 0;
                }

                OpenBrowserSafe(ObtainAuthenticatedLaunchUrl(_portalUrl));
                RunTrayControlForm(repoRoot, logDir);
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
                    string serverJs = Path.Combine(dir.FullName, "apps", "server", "dist", "index.js");
                    string pkgJson = Path.Combine(dir.FullName, "package.json");
                    if (File.Exists(serverJs) && File.Exists(pkgJson))
                    {
                        return dir.FullName;
                    }
                    string nested = Path.Combine(dir.FullName, "ambient-travel-companion");
                    if (File.Exists(Path.Combine(nested, "apps", "server", "dist", "index.js")))
                    {
                        return nested;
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

        private static void StartMlService(string pythonExe, string repoRoot, int mlPort)
        {
            string mlDir = Path.Combine(repoRoot, "apps", "ml-service");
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

        private static void StartBackendServer(
            string nodeExe,
            string repoRoot,
            string serverEntry,
            string dashboardDist,
            string dbPath,
            int apiPort,
            int mlPort)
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
            psi.Environment["DASHBOARD_DIST_DIR"] = dashboardDist;
            psi.Environment["ML_SERVICE_URL"] = "http://127.0.0.1:" + mlPort;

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

        private static string ObtainAuthenticatedLaunchUrl(string baseUrl)
        {
            try
            {
                var payload = new StringContent(
                    "{\"email\":\"admin@acme.com\",\"password\":\"atc-admin-2026\"}",
                    Encoding.UTF8,
                    "application/json");
                HttpResponseMessage resp = Http.PostAsync(baseUrl + "/api/auth/login", payload).GetAwaiter().GetResult();
                if (resp.IsSuccessStatusCode)
                {
                    string json = resp.Content.ReadAsStringAsync().GetAwaiter().GetResult();
                    Match m = Regex.Match(json, "\"token\"\\s*:\\s*\"([^\"]+)\"");
                    if (m.Success)
                    {
                        return baseUrl + "/#atc_token=" + Uri.EscapeDataString(m.Groups[1].Value);
                    }
                }
            }
            catch (Exception ex)
            {
                Log("Launcher session pre-auth fallback (" + baseUrl + "): " + ex.Message);
            }
            return baseUrl;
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

        private static void RunTrayControlForm(string repoRoot, string logDir)
        {
            var form = new Form
            {
                Text = "ATC — Ambient Travel Companion Portal",
                Size = new Size(520, 260),
                StartPosition = FormStartPosition.CenterScreen,
                FormBorderStyle = FormBorderStyle.FixedDialog,
                MaximizeBox = false,
                BackColor = Color.FromArgb(15, 23, 42),
                ForeColor = Color.White
            };

            var title = new Label
            {
                Text = "Agentic AI Travel Disruption & Itinerary Rescheduling System",
                Font = new Font("Segoe UI", 10.5f, FontStyle.Bold),
                Location = new Point(20, 18),
                Size = new Size(465, 26),
                ForeColor = Color.FromArgb(34, 211, 238)
            };

            var status = new Label
            {
                Text = "Portal Live: " + _portalUrl +
                       "\nBackend Port: " + _apiPort + "  |  ML Service Port: " + _mlPort +
                       "\nLogs: " + logDir,
                Font = new Font("Segoe UI", 9f),
                Location = new Point(20, 52),
                Size = new Size(465, 68),
                ForeColor = Color.FromArgb(203, 213, 225)
            };

            var openBtn = new Button
            {
                Text = "Open ATC Portal",
                Location = new Point(20, 140),
                Size = new Size(150, 38),
                BackColor = Color.FromArgb(6, 182, 212),
                ForeColor = Color.White,
                FlatStyle = FlatStyle.Flat
            };
            openBtn.Click += (s, e) => OpenBrowserSafe(_portalUrl);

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
