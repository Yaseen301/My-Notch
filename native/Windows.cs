using System;
using System.Collections.Generic;
using System.Drawing;
using System.Drawing.Imaging;
using System.Diagnostics;
using System.Linq;
using System.IO;
using System.IO.Compression;
using System.Management;
using System.Net.NetworkInformation;
using System.Runtime.InteropServices;
using System.Runtime.InteropServices.WindowsRuntime;
using System.Threading.Tasks;
using System.Web.Script.Serialization;
using System.Windows.Forms;
using Microsoft.Win32;
using Windows.ApplicationModel.DataTransfer;
using Windows.Graphics.Imaging;
using Windows.Media.Control;
using Windows.Media.Ocr;
using Windows.Storage;
using Windows.Storage.Streams;

class NativeBridge {
    static Task<T> Win<T>(Windows.Foundation.IAsyncOperation<T> op) {
        var task=new TaskCompletionSource<T>();
        op.Completed=(result,status)=>{
            try {task.SetResult(result.GetResults());}
            catch(Exception ex){task.SetException(ex);}
        };
        return task.Task;
    }
    [DllImport("user32")] static extern bool LockWorkStation();
    [DllImport("user32")] static extern IntPtr GetForegroundWindow();
    [DllImport("user32")] static extern uint GetWindowThreadProcessId(IntPtr hwnd,out int pid);
    static string Foreground(){
        int pid;
        GetWindowThreadProcessId(GetForegroundWindow(),out pid);
        if(pid<=0)return null;
        try {using(var p=Process.GetProcessById(pid))return p.ProcessName;}
        catch{return null;}
    }
    [DllImport("user32")] static extern void keybd_event(byte key,byte scan,int flags,UIntPtr extra);
    [DllImport("user32", CharSet=CharSet.Unicode)] static extern IntPtr SendMessageTimeout(IntPtr hwnd,int msg,IntPtr param,string name,int flags,int ms,out IntPtr result);
    [DllImport("user32")] static extern uint GetClipboardSequenceNumber();
    [DllImport("user32")] static extern bool OpenClipboard(IntPtr owner);
    [DllImport("user32")] static extern bool CloseClipboard();
    [DllImport("user32")] static extern bool IsClipboardFormatAvailable(uint format);
    [DllImport("user32")] static extern IntPtr GetClipboardData(uint format);
    [DllImport("kernel32")] static extern IntPtr GlobalLock(IntPtr handle);
    [DllImport("kernel32")] static extern bool GlobalUnlock(IntPtr handle);
    [DllImport("kernel32")] static extern UIntPtr GlobalSize(IntPtr handle);

    static string ClipboardChange(ref uint previous) {
        const uint unicodeText=13;
        if(GetClipboardSequenceNumber()==previous || !OpenClipboard(IntPtr.Zero))return null;
        try {
            previous=GetClipboardSequenceNumber();
            if(!IsClipboardFormatAvailable(unicodeText))return null;
            var data=GetClipboardData(unicodeText);
            if(data==IntPtr.Zero)return null;
            // Bound the read even when another program copied a very large document.
            int length=(int)Math.Min(GlobalSize(data).ToUInt64()/2,32001UL);
            var ptr=GlobalLock(data);
            if(ptr==IntPtr.Zero)return null;
            try {
                var text=Marshal.PtrToStringUni(ptr,length);
                int end=text.IndexOf('\0');
                return end>=0 ? text.Substring(0,end) : null;
            } finally { GlobalUnlock(data); }
        } finally { CloseClipboard(); }
    }
    [DllImport("kernel32")] static extern int GetSystemPowerStatus(out Power data);
    [StructLayout(LayoutKind.Sequential)] struct Power {public byte ac,flag,percent,saver; public int left,full;}
    [ComImport,Guid("BCDE0395-E52F-467C-8E3D-C4579291692E")] class MMDevices {}
    [ComImport,Guid("A95664D2-9614-4F35-A746-DE8DB63617E6"),InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IDevices {void Skip(); void GetDefault(int flow,int role,out IDevice device);}
    [ComImport,Guid("D666063F-1587-4E43-81F1-B948E807363F"),InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IDevice {void Activate(ref Guid guid,int context,IntPtr args,[MarshalAs(UnmanagedType.IUnknown)] out object endpoint);}
    [ComImport,Guid("5CDF2C82-841E-4546-9722-0CF74078229A"),InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IVolume {
        void A();void B();void C();void D();void SetVolume(float v,ref Guid g);void E();void GetVolume(out float v);
        void H();void I();void J();void K();void SetMute(bool b,ref Guid g);void GetMute(out bool b);
    }
    static IVolume Volume(int flow) {
        IDevice device; object endpoint;
        ((IDevices)new MMDevices()).GetDefault(flow,0,out device);
        var id=typeof(IVolume).GUID;
        device.Activate(ref id,23,IntPtr.Zero,out endpoint);
        return (IVolume)endpoint;
    }
    [ComImport,Guid("3A3DCD6C-3EAB-43DC-BCDE-45671CE800C8"),InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IShare {
        IntPtr GetForWindow(IntPtr window,ref Guid id);
        void ShowShareUIForWindow(IntPtr window);
    }
    static DataTransferManager manager;
    static string[] sharePaths;
    static void Share(string[] a) {
        var hwnd=new IntPtr(long.Parse(a[1]));
        var factory=(IShare)WindowsRuntimeMarshal.GetActivationFactory(typeof(DataTransferManager));
        if(manager==null) {
            Guid id=new Guid("A5CAEE9B-8708-49D1-8D36-67D25D8DA00C");
            IntPtr ptr=factory.GetForWindow(hwnd,ref id);
            manager=(DataTransferManager)Marshal.GetObjectForIUnknown(ptr);
            Marshal.Release(ptr);
            manager.DataRequested+=async (sender,e)=>{
                var defer=e.Request.GetDeferral();
                try {
                    var files=new List<IStorageItem>();
                    foreach(string path in sharePaths) files.Add(await Win(StorageFile.GetFileFromPathAsync(path)));
                    e.Request.Data.Properties.Title=files[0].Name;
                    e.Request.Data.SetStorageItems(files);
                } catch {e.Request.FailWithDisplayText("File unavailable. Check its location.");}
                finally {defer.Complete();}
            };
        }
        sharePaths=a.Skip(2).ToArray();
        factory.ShowShareUIForWindow(hwnd);
    }
    static async Task<string> ReadText() {
        uint before=GetClipboardSequenceNumber();
        KeysDown(0x5B,0x10,0x53);
        for(int i=0;i<240;i++) {
            await Task.Delay(250);
            if(GetClipboardSequenceNumber()==before || !System.Windows.Forms.Clipboard.ContainsImage()) continue;
            using(var image=System.Windows.Forms.Clipboard.GetImage())
            using(var stream=new InMemoryRandomAccessStream()) {
                var bytes=new MemoryStream();
                image.Save(bytes,ImageFormat.Png);
                using(var writer=new DataWriter(stream)) {
                    writer.WriteBytes(bytes.ToArray());
                    await Win(writer.StoreAsync());
                    writer.DetachStream();
                }
                stream.Seek(0);
                var decoder=await Win(BitmapDecoder.CreateAsync(stream));
                var engine=OcrEngine.TryCreateFromUserProfileLanguages();
                if(engine==null) throw new Exception("Install a Windows OCR language pack.");
                using(var bitmap=await Win(decoder.GetSoftwareBitmapAsync(BitmapPixelFormat.Bgra8,BitmapAlphaMode.Ignore))){
                    var result=await Win(engine.RecognizeAsync(bitmap));
                    return String.Join(Environment.NewLine,result.Lines.Select(l=>l.Text));
                }
            }
        }
        return "";
    }
    static void KeysDown(params byte[] keys) {
        foreach(var k in keys) keybd_event(k,0,0,UIntPtr.Zero);
        foreach(var k in keys.Reverse()) keybd_event(k,0,2,UIntPtr.Zero);
    }
    static double Wmi(string table,string field) {
        using(var query=new ManagementObjectSearcher("root\\wmi","SELECT "+field+" FROM "+table))
        using(var rows=query.Get()) return rows.Cast<ManagementObject>().Sum(r=>Convert.ToDouble(r[field]));
    }
    static object Stats() {
        long rx=0,tx=0;
        foreach(var adapter in NetworkInterface.GetAllNetworkInterfaces()) {
            if(adapter.OperationalStatus!=OperationalStatus.Up || adapter.NetworkInterfaceType==NetworkInterfaceType.Loopback)continue;
            var data=adapter.GetIPStatistics();
            rx+=data.BytesReceived; tx+=data.BytesSent;
        }
        double health=0,temp=0,gpu=-1;
        try {var capacity=Wmi("BatteryStaticData","DesignedCapacity"); if(capacity>0) health=Math.Round(100*Wmi("BatteryFullChargedCapacity","FullChargedCapacity")/capacity);}catch{}
        try {temp=Math.Round(Wmi("MSAcpi_ThermalZoneTemperature","CurrentTemperature")/10-273.15);if(temp<1||temp>130)temp=0;}catch{}
        try {
            using(var query=new ManagementObjectSearcher("SELECT Name,UtilizationPercentage FROM Win32_PerfFormattedData_GPUPerformanceCounters_GPUEngine WHERE Name LIKE '%engtype_3D'"))
            using(var rows=query.Get()) if(rows.Count>0)gpu=Math.Min(100,rows.Cast<ManagementObject>().Sum(r=>Convert.ToDouble(r["UtilizationPercentage"])));
        } catch{}
        return new {rx,tx,health,temp,gpu};
    }
    static async Task<object> Media(string action,string value) {
        var mgr=await Win(GlobalSystemMediaTransportControlsSessionManager.RequestAsync());
        var session=mgr.GetCurrentSession();
        if(session==null) return null;
        if(action=="play")await Win(session.TryTogglePlayPauseAsync());
        if(action=="next")await Win(session.TrySkipNextAsync());
        if(action=="prev")await Win(session.TrySkipPreviousAsync());
        if(action=="seek")await Win(session.TryChangePlaybackPositionAsync(TimeSpan.FromSeconds(int.Parse(value)).Ticks));
        var meta=await Win(session.TryGetMediaPropertiesAsync());
        var timeline=session.GetTimelineProperties();
        var playing=session.GetPlaybackInfo().PlaybackStatus==GlobalSystemMediaTransportControlsSessionPlaybackStatus.Playing;
        double pos=timeline.Position.TotalSeconds;
        if(playing)pos+=(DateTimeOffset.Now-timeline.LastUpdatedTime).TotalSeconds;
        float volume=1;
        try {Volume(0).GetVolume(out volume);} catch{}
        return new {title=meta.Title,artist=meta.Artist,app=session.SourceAppUserModelId,playing,pos,duration=timeline.EndTime.TotalSeconds,volume};
    }
    static async Task<object> Run(string[] a) {
        Guid g=Guid.Empty;
        switch(a[0]) {
        case "foreground": return Foreground();
        case "power": Power p; GetSystemPowerStatus(out p); return new {level=p.percent,plugged=p.ac==1};
        case "stats": return await Task.Run(()=>Stats());
        case "media": return await Media(a[1],a.Length>2?a[2]:"");
        case "volume": Volume(0).SetVolume(int.Parse(a[1])/100f,ref g); break;
        case "mic": bool muted;var mic=Volume(1);mic.GetMute(out muted);mic.SetMute(!muted,ref g);return !muted;
        case "lock": LockWorkStation();break;
        case "desktop": KeysDown(0x5B,0x44);break;
        case "snip": KeysDown(0x5B,0x10,0x53);break;
        case "record": KeysDown(0x5B,0x10,0x52);break;
        case "ocr": return await ReadText();
        case "theme":
            using(var key=Registry.CurrentUser.OpenSubKey(@"Software\Microsoft\Windows\CurrentVersion\Themes\Personalize",true)){
                int light=(int)key.GetValue("AppsUseLightTheme",1)==0?1:0;
                key.SetValue("AppsUseLightTheme",light);key.SetValue("SystemUsesLightTheme",light);
                IntPtr result;SendMessageTimeout(new IntPtr(65535),26,IntPtr.Zero,"ImmersiveColorSet",2,300,out result);
                return light==1;
            }
        case "share": Share(a);break;
        case "copyfiles":
            var paths=new System.Collections.Specialized.StringCollection();
            paths.AddRange(a.Skip(1).ToArray());System.Windows.Forms.Clipboard.SetFileDropList(paths);break;
        case "zip":
            await Task.Run(()=>{
                using(var output=new FileStream(a[1],FileMode.CreateNew))
                using(var zip=new ZipArchive(output,ZipArchiveMode.Create))
                foreach(var file in a.Skip(2)) zip.CreateEntryFromFile(file,Path.GetFileName(file));
            });break;
        default: throw new Exception("Unknown Windows command");
        }
        return true;
    }
    static readonly JavaScriptSerializer json=new JavaScriptSerializer();
    static async void Serve() {
        string line;
        while((line=await Task.Run(()=>Console.ReadLine()))!=null) {
            var a=json.Deserialize<string[]>(line);
            try {var result=await Run(a.Skip(1).ToArray());Console.WriteLine(json.Serialize(new {id=a[0],result}));}
            catch(Exception ex){Console.WriteLine(json.Serialize(new {id=a[0],error=ex.Message}));}
        }
        Application.ExitThread();
    }
    [STAThread] static void Main(string[] args){
        Console.InputEncoding=new System.Text.UTF8Encoding(false);
        Console.OutputEncoding=new System.Text.UTF8Encoding(false);
        if(args.Length==1 && args[0]=="--clipboard"){
            uint previous=GetClipboardSequenceNumber();
            while(Console.ReadLine()!=null)Console.WriteLine(json.Serialize(ClipboardChange(ref previous)));
            return;
        }
        System.Threading.SynchronizationContext.SetSynchronizationContext(new WindowsFormsSynchronizationContext());
        Serve();Application.Run();
    }
}

