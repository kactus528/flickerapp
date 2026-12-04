// Flicker Audio Bridge (test build): captures what this PC is playing (WASAPI loopback) and sends it to the
// Ganzflicker visualizer on the same network, either as a raw 48 kHz stereo stream over a WebSocket or as Opus over
// WebRTC. It listens on a plain port (8765) and a secure port (8766, with its own certificate), so the headset can
// test which routes its browser allows.
using System.Collections.Concurrent;
using System.Net;
using System.Net.NetworkInformation;
using System.Net.Sockets;
using System.Net.WebSockets;
using System.Security.Cryptography;
using System.Security.Cryptography.X509Certificates;
using System.Text;
using System.Text.Json;
using System.Threading.Channels;
using Concentus;
using Concentus.Enums;
using NAudio.CoreAudioApi;
using NAudio.Wave;
using SIPSorcery.Net;
using SIPSorceryMedia.Abstractions;

const int PLAIN = 8765, SECURE = 8766;
Console.OutputEncoding = Encoding.UTF8;
// Never vanish without a word: any error is shown, saved to crash.txt, and the window waits for a key.
AppDomain.CurrentDomain.UnhandledException += (_, e) => Fatal.Show(e.ExceptionObject as Exception);
if (Fatal.AlreadyRunning(PLAIN)) { Fatal.Wait("  Flicker Audio Bridge is already running on this PC (another window, or still closing).\n  Close the other one first, or just keep using it."); return; }
try {
var code = Pairing.LoadOrCreate();   // kept between runs, so the headset remembers it
var ips = Net.LocalIPv4s();
var cert = Cert.LoadOrCreate(ips);
var hub = new Hub();
var capture = new LoopbackCapture(hub);
try { capture.Start(); }
catch (Exception e) { Console.WriteLine("Could not capture system audio: " + e.Message); }

var builder = WebApplication.CreateBuilder(args);
builder.Logging.ClearProviders();
builder.WebHost.ConfigureKestrel(o =>
{
    o.ListenAnyIP(PLAIN);
    o.ListenAnyIP(SECURE, l => l.UseHttps(cert));
});
var app = builder.Build();
app.UseWebSockets(new WebSocketOptions { KeepAliveInterval = TimeSpan.FromSeconds(10) });
// Let the visualizer's page (another origin, on the internet) talk to this PC.
app.Use(async (ctx, next) =>
{
    var h = ctx.Response.Headers;
    h["Access-Control-Allow-Origin"] = "*";
    h["Access-Control-Allow-Methods"] = "GET, OPTIONS";
    h["Access-Control-Allow-Headers"] = "*";
    h["Access-Control-Allow-Private-Network"] = "true";
    if (HttpMethods.IsOptions(ctx.Request.Method)) { ctx.Response.StatusCode = 204; return; }
    await next();
});
app.MapGet("/", () => Results.Content("<!doctype html><meta name=viewport content='width=device-width'><body style='font:18px system-ui;background:#0b0a0f;color:#e9e4f2;padding:24px'><h2>Flicker Audio Bridge</h2><p>This secure address is approved. Go back to the visualizer and test the connection again.</p>", "text/html"));
app.MapGet("/ping", () => Results.Json(new { app = "flicker-bridge", version = 2, rate = 48000, channels = 2, device = capture.DeviceName, ips = ips.Select(i => i.ToString()).ToArray() }));

// Raw stream: one text message with the format, then 10 ms binary frames of interleaved 16-bit stereo.
app.Map("/audio", async ctx =>
{
    if (!ctx.WebSockets.IsWebSocketRequest) { ctx.Response.StatusCode = 400; return; }
    using var ws = await ctx.WebSockets.AcceptWebSocketAsync();
    if (ctx.Request.Query["code"] != code) { Log.Line($"Refused {ctx.Connection.RemoteIpAddress}: wrong pairing code ({ctx.Request.Query["code"]})"); await Ws.Text(ws, "{\"error\":\"wrong pairing code\"}"); await Ws.Close(ws); return; }
    await Ws.Text(ws, "{\"rate\":48000,\"channels\":2}");
    var client = hub.AddPcm();
    Log.Line($"Headset connected from {ctx.Connection.RemoteIpAddress} (stream, {(ctx.Request.IsHttps ? "secure" : "plain")} address)");
    var ct = ctx.RequestAborted;
    var sender = Task.Run(async () =>
    {
        try { await foreach (var buf in client.Reader.ReadAllAsync(ct)) await ws.SendAsync(buf, WebSocketMessageType.Binary, true, ct); } catch { }
    });
    await Ws.DrainUntilClosed(ws, ct, null);
    hub.RemovePcm(client);
    Log.Line("Headset disconnected (stream)");
});

// WebRTC: this socket only carries the offer, answer and network candidates; audio goes as Opus over RTP.
app.Map("/rtc", async ctx =>
{
    if (!ctx.WebSockets.IsWebSocketRequest) { ctx.Response.StatusCode = 400; return; }
    using var ws = await ctx.WebSockets.AcceptWebSocketAsync();
    if (ctx.Request.Query["code"] != code) { Log.Line($"Refused {ctx.Connection.RemoteIpAddress}: wrong pairing code ({ctx.Request.Query["code"]})"); await Ws.Text(ws, "{\"error\":\"wrong pairing code\"}"); await Ws.Close(ws); return; }
    var pc = new RTCPeerConnection(new RTCConfiguration());
    var fmt = new AudioFormat(AudioCodecsEnum.OPUS, 111, 48000, 2, "minptime=10;useinbandfec=1;stereo=1;sprop-stereo=1");
    pc.addTrack(new MediaStreamTrack(fmt, MediaStreamStatusEnum.SendOnly));
    pc.onicecandidate += c => { if (c != null) _ = Ws.Text(ws, "{\"type\":\"candidate\",\"candidate\":" + c.toJSON() + "}"); };
    pc.onconnectionstatechange += st =>
    {
        Log.Line("WebRTC: " + st);
        if (st == RTCPeerConnectionState.connected) hub.AddRtc(pc);
        else if (st is RTCPeerConnectionState.failed or RTCPeerConnectionState.closed or RTCPeerConnectionState.disconnected) hub.RemoveRtc(pc);
    };
    Log.Line($"Headset connecting from {ctx.Connection.RemoteIpAddress} (WebRTC, {(ctx.Request.IsHttps ? "secure" : "plain")} address)");
    await Ws.DrainUntilClosed(ws, ctx.RequestAborted, async msg =>
    {
        using var doc = JsonDocument.Parse(msg);
        var root = doc.RootElement;
        var type = root.GetProperty("type").GetString();
        if (type == "offer")
        {
            var res = pc.setRemoteDescription(new RTCSessionDescriptionInit { type = RTCSdpType.offer, sdp = root.GetProperty("sdp").GetString() });
            if (res != SetDescriptionResultEnum.OK) { await Ws.Text(ws, "{\"error\":\"offer rejected: " + res + "\"}"); return; }
            var answer = pc.createAnswer(null);
            await pc.setLocalDescription(answer);
            await Ws.Text(ws, JsonSerializer.Serialize(new { type = "answer", sdp = answer.sdp }));
        }
        else if (type == "candidate" && root.TryGetProperty("candidate", out var c) && c.ValueKind == JsonValueKind.Object)
        {
            var init = new RTCIceCandidateInit
            {
                candidate = c.GetProperty("candidate").GetString(),
                sdpMid = c.TryGetProperty("sdpMid", out var mid) ? mid.GetString() : "0",
                sdpMLineIndex = c.TryGetProperty("sdpMLineIndex", out var idx) && idx.ValueKind == JsonValueKind.Number ? (ushort)idx.GetInt32() : (ushort)0
            };
            if (!string.IsNullOrEmpty(init.candidate)) pc.addIceCandidate(init);
        }
    });
    hub.RemoveRtc(pc);
    pc.close();
    Log.Line("Headset disconnected (WebRTC)");
});

Console.WriteLine();
Console.WriteLine("  FLICKER AUDIO BRIDGE  (test build)");
Console.WriteLine("  ----------------------------------");
Console.WriteLine($"  Capturing:     {capture.DeviceName}");
Console.WriteLine($"  Pairing code:  {code}   (stays the same every time; press N for a new one)");
Console.WriteLine("  PC address (the visualizer can find this itself: press Find my PC):");
foreach (var ip in ips) Console.WriteLine($"                 {ip}");
if (ips.Count > 0) Console.WriteLine($"  Secure page:   https://{ips[0]}:{SECURE}/   (open once on the Quest and accept the warning)");
Console.WriteLine("  If Windows asks about network access, allow it on private networks.");
Console.WriteLine();
Console.WriteLine("  Output devices (press a number to capture a different one, D to list again):");
try { Devices.Print(capture.DeviceId); } catch (Exception e) { Console.WriteLine("     (could not list the output devices: " + e.Message + ")"); }
_ = Task.Run(() =>
{
    while (true)
    {
        var k = Console.ReadKey(true);
        if (k.Key == ConsoleKey.D) { Devices.Print(capture.DeviceId); continue; }
        if (k.Key == ConsoleKey.N) { code = Pairing.New(); Log.Line($"New pairing code: {code}  (type it in the visualizer once)"); continue; }
        if (k.KeyChar >= '1' && k.KeyChar <= '9')
        {
            var list = Devices.List(); int i = k.KeyChar - '1';
            if (i < list.Count) { try { capture.Switch(list[i]); Log.Line("Now capturing: " + capture.DeviceName); } catch (Exception e) { Log.Line("Could not capture that device: " + e.Message); } }
        }
    }
});
Console.WriteLine();
Console.WriteLine("  Waiting for headset connection...");
_ = Task.Run(async () =>
{
    while (true)
    {
        await Task.Delay(250);
        var n = (int)Math.Round(Math.Min(1, hub.Level * 3) * 20);
        Console.Title = $"Flicker Audio Bridge  [{new string('|', n)}{new string('.', 20 - n)}]  code {code}  clients {hub.Clients}";
    }
});
await app.RunAsync();
} catch (Exception e) { Fatal.Show(e); }

static class Fatal
{
    static string Dir => Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "FlickerBridge");
    // Is something already answering on our port? (an earlier copy of the app)
    public static bool AlreadyRunning(int port)
    {
        try { using var c = new TcpClient(); var t = c.ConnectAsync(IPAddress.Loopback, port); return t.Wait(400) && c.Connected; } catch { return false; }
    }
    public static void Show(Exception? e)
    {
        var msg = e?.ToString() ?? "unknown error";
        try { Directory.CreateDirectory(Dir); File.WriteAllText(Path.Combine(Dir, "crash.txt"), DateTime.Now + "\n" + msg); } catch { }
        var inUse = e is IOException && (e.InnerException is SocketException se && se.SocketErrorCode == SocketError.AddressAlreadyInUse || msg.Contains("address already in use", StringComparison.OrdinalIgnoreCase));
        Wait(inUse
            ? $"  Port 8765 or 8766 is already in use: another Flicker Audio Bridge (or another program) is holding it.\n  Close it and start this again."
            : $"  Flicker Audio Bridge stopped because of an error:\n\n  {e?.GetType().Name}: {e?.Message}\n\n  The details are saved in {Path.Combine(Dir, "crash.txt")}");
    }
    public static void Wait(string text)
    {
        try { Console.WriteLine(); Console.WriteLine(text); Console.WriteLine(); Console.WriteLine("  Press any key to close."); if (!Console.IsInputRedirected) Console.ReadKey(true); } catch { }
        Environment.Exit(1);
    }
}

static class Log { public static void Line(string s) => Console.WriteLine($"  {DateTime.Now:HH:mm:ss}  {s}"); }

static class Ws
{
    public static Task Text(WebSocket ws, string s) => ws.State == WebSocketState.Open ? ws.SendAsync(Encoding.UTF8.GetBytes(s), WebSocketMessageType.Text, true, CancellationToken.None) : Task.CompletedTask;
    public static async Task Close(WebSocket ws) { try { await ws.CloseAsync(WebSocketCloseStatus.PolicyViolation, "closing", CancellationToken.None); } catch { } }
    public static async Task DrainUntilClosed(WebSocket ws, CancellationToken ct, Func<string, Task>? onText)
    {
        var buf = new byte[64 * 1024]; var sb = new StringBuilder();
        try
        {
            while (ws.State == WebSocketState.Open)
            {
                var r = await ws.ReceiveAsync(buf, ct);
                if (r.MessageType == WebSocketMessageType.Close) break;
                if (r.MessageType != WebSocketMessageType.Text || onText == null) continue;
                sb.Append(Encoding.UTF8.GetString(buf, 0, r.Count));
                if (r.EndOfMessage) { var m = sb.ToString(); sb.Clear(); try { await onText(m); } catch (Exception e) { Log.Line("Message error: " + e.Message); } }
            }
        }
        catch { }
    }
}

class Hub
{
    readonly ConcurrentDictionary<Channel<byte[]>, byte> pcm = new();
    readonly ConcurrentDictionary<RTCPeerConnection, byte> rtc = new();
    IOpusEncoder? enc;
    readonly short[] opusIn = new short[960 * 2];
    readonly byte[] opusOut = new byte[1500];
    int opusFill;
    public float Level;
    public int Clients => pcm.Count + rtc.Count;
    public Channel<byte[]> AddPcm()
    {
        var c = Channel.CreateBounded<byte[]>(new BoundedChannelOptions(40) { FullMode = BoundedChannelFullMode.DropOldest });
        pcm[c] = 0; return c;
    }
    public void RemovePcm(Channel<byte[]> c) { pcm.TryRemove(c, out _); c.Writer.TryComplete(); }
    public void AddRtc(RTCPeerConnection pc) => rtc[pc] = 0;
    public void RemoveRtc(RTCPeerConnection pc) => rtc.TryRemove(pc, out _);

    // 10 ms of 48 kHz stereo, interleaved floats.
    public void Push(float[] f)
    {
        float peak = 0; foreach (var v in f) peak = Math.Max(peak, Math.Abs(v));
        Level = Math.Max(peak, Level * 0.9f);
        if (!pcm.IsEmpty)
        {
            var b = new byte[f.Length * 2];
            for (int i = 0; i < f.Length; i++) { var s = (short)Math.Clamp(f[i] * 32767f, -32768f, 32767f); b[2 * i] = (byte)s; b[2 * i + 1] = (byte)(s >> 8); }
            foreach (var c in pcm.Keys) c.Writer.TryWrite(b);
        }
        if (!rtc.IsEmpty)
        {
            if (enc == null)
            {
                enc = OpusCodecFactory.CreateEncoder(48000, 2, OpusApplication.OPUS_APPLICATION_AUDIO);   // music, not speech
                enc.Bitrate = 160000; enc.SignalType = OpusSignal.OPUS_SIGNAL_MUSIC; enc.Complexity = 8;
            }
            foreach (var v in f)
            {
                opusIn[opusFill++] = (short)Math.Clamp(v * 32767f, -32768f, 32767f);
                if (opusFill == opusIn.Length)
                {
                    int n = enc.Encode(opusIn, 960, opusOut, opusOut.Length);
                    var pkt = opusOut.AsSpan(0, n).ToArray();
                    foreach (var pc in rtc.Keys) { try { pc.SendAudio(960, pkt); } catch { } }
                    opusFill = 0;
                }
            }
        }
    }
}

// System audio via WASAPI loopback, converted to 48 kHz stereo floats and handed to the hub in 10 ms blocks.
// When nothing is playing Windows sends nothing, so silence is filled in to keep the stream steady.
class LoopbackCapture
{
    readonly Hub hub;
    WasapiLoopbackCapture? cap;
    WaveFormat? wf;
    double phase; float pl, pr; bool primed;
    readonly List<float> outBuf = new(4096);
    long lastData = Environment.TickCount64, emitted, idleStart;
    public string DeviceName = "(no device)", DeviceId = "";
    public LoopbackCapture(Hub h) { hub = h; }
    // Start with the device you chose last time, if it's still there; otherwise Windows' default output.
    public void Start()
    {
        var saved = Devices.SavedId();
        var dev = Devices.List().FirstOrDefault(d => d.ID == saved) ?? new MMDeviceEnumerator().GetDefaultAudioEndpoint(DataFlow.Render, Role.Multimedia);
        Open(dev);
        new Thread(SilenceLoop) { IsBackground = true }.Start();
    }
    public void Switch(MMDevice dev) { Open(dev); Devices.Save(dev.ID); }
    void Open(MMDevice dev)
    {
        var old = cap; cap = null;
        if (old != null) { old.DataAvailable -= OnData; try { old.StopRecording(); } catch { } old.Dispose(); }
        lock (outBuf) { primed = false; phase = 0; outBuf.Clear(); }
        DeviceName = dev.FriendlyName; DeviceId = dev.ID;
        var c = new WasapiLoopbackCapture(dev);
        wf = c.WaveFormat;
        c.DataAvailable += OnData;
        c.StartRecording();
        cap = c;
    }
    void OnData(object? s, WaveInEventArgs e)
    {
        if (wf == null) return;
        lastData = Environment.TickCount64;
        int ch = wf.Channels, bps = wf.BitsPerSample / 8, frames = e.BytesRecorded / (ch * bps);
        double step = wf.SampleRate / 48000.0;
        lock (outBuf)
        {
            for (int i = 0; i < frames; i++)
            {
                float l = Read(e.Buffer, i * ch * bps, bps), r = ch > 1 ? Read(e.Buffer, (i * ch + 1) * bps, bps) : l;
                if (!primed) { pl = l; pr = r; primed = true; continue; }
                while (phase < 1.0) { outBuf.Add(pl + (l - pl) * (float)phase); outBuf.Add(pr + (r - pr) * (float)phase); phase += step; }
                phase -= 1.0; pl = l; pr = r;
            }
            Flush();
        }
    }
    void Flush()
    {
        while (outBuf.Count >= 960)
        {
            var blk = outBuf.GetRange(0, 960).ToArray(); outBuf.RemoveRange(0, 960);
            hub.Push(blk);
        }
    }
    void SilenceLoop()
    {
        var silence = new float[960];
        while (true)
        {
            Thread.Sleep(10);
            var now = Environment.TickCount64;
            if (now - lastData < 60) { idleStart = 0; continue; }
            if (idleStart == 0) { idleStart = now; emitted = 0; }
            var due = (now - idleStart) / 10;
            while (emitted < due) { hub.Push(silence); emitted++; }
        }
    }
    static float Read(byte[] b, int o, int bps) => bps switch
    {
        4 => BitConverter.ToSingle(b, o),                                       // shared-mode loopback is 32-bit float
        2 => BitConverter.ToInt16(b, o) / 32768f,
        3 => ((b[o] | (b[o + 1] << 8) | ((sbyte)b[o + 2] << 16))) / 8388608f,
        _ => 0f
    };
}

static class Pairing
{
    static string Store => Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "FlickerBridge", "code.txt");
    public static string LoadOrCreate()
    {
        try { if (File.Exists(Store)) { var c = File.ReadAllText(Store).Trim(); if (c.Length >= 4 && c.All(char.IsDigit)) return c; } } catch { }
        return New();
    }
    public static string New()
    {
        var c = Random.Shared.Next(1000, 10000).ToString();
        try { Directory.CreateDirectory(Path.GetDirectoryName(Store)!); File.WriteAllText(Store, c); } catch { }
        return c;
    }
}

static class Devices
{
    static string Store => Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "FlickerBridge", "device.txt");
    public static List<MMDevice> List() => new MMDeviceEnumerator().EnumerateAudioEndPoints(DataFlow.Render, DeviceState.Active).ToList();
    public static void Print(string current)
    {
        var l = List();
        for (int i = 0; i < l.Count && i < 9; i++) Console.WriteLine($"     {i + 1}  {(l[i].ID == current ? "> " : "  ")}{l[i].FriendlyName}");
    }
    public static string? SavedId() { try { return File.Exists(Store) ? File.ReadAllText(Store).Trim() : null; } catch { return null; } }
    public static void Save(string id) { try { Directory.CreateDirectory(Path.GetDirectoryName(Store)!); File.WriteAllText(Store, id); } catch { } }
}

static class Net
{
    public static List<IPAddress> LocalIPv4s() => NetworkInterface.GetAllNetworkInterfaces()
        .Where(n => n.OperationalStatus == OperationalStatus.Up && n.NetworkInterfaceType != NetworkInterfaceType.Loopback && n.NetworkInterfaceType != NetworkInterfaceType.Tunnel)
        .SelectMany(n => n.GetIPProperties().UnicastAddresses)
        .Select(a => a.Address)
        .Where(a => a.AddressFamily == AddressFamily.InterNetwork && !a.ToString().StartsWith("169.254."))
        .Distinct().ToList();
}

static class Cert
{
    // A self-signed certificate for this PC's addresses, kept between runs so you only approve it once.
    public static X509Certificate2 LoadOrCreate(List<IPAddress> ips)
    {
        var dir = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "FlickerBridge");
        Directory.CreateDirectory(dir);
        var path = Path.Combine(dir, "bridge.pfx"); var meta = Path.Combine(dir, "bridge-ips.txt");
        var key = string.Join(",", ips.Select(i => i.ToString()).OrderBy(x => x));
        if (File.Exists(path) && File.Exists(meta) && File.ReadAllText(meta) == key)
            return new X509Certificate2(path, "flicker", X509KeyStorageFlags.Exportable);
        using var rsa = RSA.Create(2048);
        var req = new CertificateRequest("CN=Flicker Audio Bridge", rsa, HashAlgorithmName.SHA256, RSASignaturePadding.Pkcs1);
        var san = new SubjectAlternativeNameBuilder(); san.AddDnsName("localhost"); san.AddIpAddress(IPAddress.Loopback);
        foreach (var ip in ips) san.AddIpAddress(ip);
        req.CertificateExtensions.Add(san.Build());
        req.CertificateExtensions.Add(new X509KeyUsageExtension(X509KeyUsageFlags.DigitalSignature | X509KeyUsageFlags.KeyEncipherment, false));
        req.CertificateExtensions.Add(new X509EnhancedKeyUsageExtension(new OidCollection { new Oid("1.3.6.1.5.5.7.3.1") }, false));
        using var c = req.CreateSelfSigned(DateTimeOffset.UtcNow.AddDays(-1), DateTimeOffset.UtcNow.AddDays(395));
        var bytes = c.Export(X509ContentType.Pfx, "flicker");
        File.WriteAllBytes(path, bytes); File.WriteAllText(meta, key);
        return new X509Certificate2(bytes, "flicker", X509KeyStorageFlags.Exportable);
    }
}
