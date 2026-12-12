// LurHost.exe: runs Lur's body on Chakra, the JavaScript engine that ships with Windows
// (chakra.dll, the "Edge" JsRT API), with no Node.js. C# 5, so the .NET Framework compiler
// that is already in Windows builds it (lur-chakra.cmd does this):
//
//   %WINDIR%\Microsoft.NET\Framework64\v4.0.30319\csc.exe /nologo /optimize /platform:x64 /out:LurHost.exe LurHost.cs
//
//   LurHost.exe <Lur folder> [--root <folder>] [--plugins folder] …   (MCP over stdin/stdout)
//
// What it does: makes one runtime and context, gives the script one global object,
// __host, with native functions for files, stdout and the environment, runs
// host/windows/bootstrap.js, then feeds each line of stdin to __lur_line(line) and runs
// the promise jobs Chakra queued. No network functions are given (host.net is null).
//
// Not run yet: written on Linux, never compiled or run on Windows (README.md says how to
// check it). Whether chakra.dll is still present on a given Windows 11 build is also
// unchecked.
using System;
using System.Collections.Generic;
using System.IO;
using System.Runtime.InteropServices;
using System.Security.Cryptography;
using System.Text;

static class Js
{
    public const int NoError = 0;
    public const int ScriptException = 0x30001;
    public const int ScriptCompile = 0x30002;

    public delegate IntPtr NativeFunction(IntPtr callee, [MarshalAs(UnmanagedType.U1)] bool isConstructCall, IntPtr arguments, ushort argumentCount, IntPtr callbackState);
    public delegate void PromiseContinuationCallback(IntPtr task, IntPtr callbackState);

    [DllImport("chakra.dll")] public static extern int JsCreateRuntime(int attributes, IntPtr threadService, out IntPtr runtime);
    [DllImport("chakra.dll")] public static extern int JsCreateContext(IntPtr runtime, out IntPtr context);
    [DllImport("chakra.dll")] public static extern int JsSetCurrentContext(IntPtr context);
    [DllImport("chakra.dll")] public static extern int JsDisposeRuntime(IntPtr runtime);
    [DllImport("chakra.dll", CharSet = CharSet.Unicode)] public static extern int JsRunScript(string script, IntPtr sourceContext, string sourceUrl, out IntPtr result);
    [DllImport("chakra.dll")] public static extern int JsGetGlobalObject(out IntPtr global);
    [DllImport("chakra.dll")] public static extern int JsCreateObject(out IntPtr obj);
    [DllImport("chakra.dll")] public static extern int JsCreateFunction(NativeFunction function, IntPtr callbackState, out IntPtr result);
    [DllImport("chakra.dll", CharSet = CharSet.Unicode)] public static extern int JsGetPropertyIdFromName(string name, out IntPtr propertyId);
    [DllImport("chakra.dll")] public static extern int JsSetProperty(IntPtr obj, IntPtr propertyId, IntPtr value, [MarshalAs(UnmanagedType.U1)] bool useStrictRules);
    [DllImport("chakra.dll")] public static extern int JsGetProperty(IntPtr obj, IntPtr propertyId, out IntPtr value);
    [DllImport("chakra.dll", CharSet = CharSet.Unicode)] public static extern int JsPointerToString(string value, UIntPtr length, out IntPtr result);
    [DllImport("chakra.dll")] public static extern int JsStringToPointer(IntPtr value, out IntPtr buffer, out UIntPtr length);
    [DllImport("chakra.dll")] public static extern int JsConvertValueToString(IntPtr value, out IntPtr result);
    [DllImport("chakra.dll")] public static extern int JsNumberToDouble(IntPtr value, out double result);
    [DllImport("chakra.dll")] public static extern int JsDoubleToNumber(double value, out IntPtr result);
    [DllImport("chakra.dll")] public static extern int JsBoolToBoolean([MarshalAs(UnmanagedType.U1)] bool value, out IntPtr result);
    [DllImport("chakra.dll")] public static extern int JsGetUndefinedValue(out IntPtr result);
    [DllImport("chakra.dll")] public static extern int JsGetNullValue(out IntPtr result);
    [DllImport("chakra.dll")] public static extern int JsGetValueType(IntPtr value, out int type);
    [DllImport("chakra.dll")] public static extern int JsCallFunction(IntPtr function, IntPtr[] arguments, ushort argumentCount, out IntPtr result);
    [DllImport("chakra.dll")] public static extern int JsCreateError(IntPtr message, out IntPtr error);
    [DllImport("chakra.dll")] public static extern int JsSetException(IntPtr exception);
    [DllImport("chakra.dll")] public static extern int JsGetAndClearException(out IntPtr exception);
    [DllImport("chakra.dll")] public static extern int JsSetPromiseContinuationCallback(PromiseContinuationCallback callback, IntPtr callbackState);
    [DllImport("chakra.dll")] public static extern int JsAddRef(IntPtr reference, out uint count);
    [DllImport("chakra.dll")] public static extern int JsRelease(IntPtr reference, out uint count);

    public static void Check(int code, string what)
    {
        if (code != NoError) throw new InvalidOperationException(what + " failed: JsErrorCode 0x" + code.ToString("X"));
    }
    public static IntPtr Str(string s)
    {
        IntPtr v; Check(JsPointerToString(s, (UIntPtr)s.Length, out v), "JsPointerToString"); return v;
    }
    public static string ToStr(IntPtr value)
    {
        IntPtr s; Check(JsConvertValueToString(value, out s), "JsConvertValueToString");
        IntPtr buffer; UIntPtr length;
        Check(JsStringToPointer(s, out buffer, out length), "JsStringToPointer");
        return Marshal.PtrToStringUni(buffer, (int)length.ToUInt32());
    }
    public static IntPtr Undefined() { IntPtr v; JsGetUndefinedValue(out v); return v; }
    public static IntPtr Null() { IntPtr v; JsGetNullValue(out v); return v; }
    public static IntPtr Bool(bool b) { IntPtr v; JsBoolToBoolean(b, out v); return v; }
    public static void Set(IntPtr obj, string name, IntPtr value)
    {
        IntPtr id; Check(JsGetPropertyIdFromName(name, out id), "JsGetPropertyIdFromName");
        Check(JsSetProperty(obj, id, value, true), "JsSetProperty " + name);
    }
    public static IntPtr Get(IntPtr obj, string name)
    {
        IntPtr id, v; Check(JsGetPropertyIdFromName(name, out id), "JsGetPropertyIdFromName");
        Check(JsGetProperty(obj, id, out v), "JsGetProperty " + name); return v;
    }
    // Throws a JavaScript Error with this message in the calling script.
    public static IntPtr Throw(string message)
    {
        IntPtr error; JsCreateError(Str(message), out error); JsSetException(error); return IntPtr.Zero;
    }
}

static class LurHost
{
    static string lurDir;
    static string[] scriptArgs;
    static Stream stdout;
    static readonly UTF8Encoding Utf8 = new UTF8Encoding(false);
    static readonly Queue<IntPtr> jobs = new Queue<IntPtr>();
    static readonly List<Js.NativeFunction> keep = new List<Js.NativeFunction>();   // delegates stay alive
    static Js.PromiseContinuationCallback onJob;
    static int sourceContext = 1;

    static IntPtr Arg(IntPtr args, ushort count, int i)
    {
        // args[0] is "this"; the script's first argument is args[1].
        if (i + 1 >= count) return Js.Undefined();
        return Marshal.ReadIntPtr(args, (i + 1) * IntPtr.Size);
    }
    static string ArgStr(IntPtr args, ushort count, int i) { return Js.ToStr(Arg(args, count, i)); }

    static void Define(IntPtr obj, string name, Func<IntPtr, ushort, IntPtr> body)
    {
        Js.NativeFunction f = delegate (IntPtr callee, bool construct, IntPtr args, ushort count, IntPtr state)
        {
            try { return body(args, count); }
            catch (Exception e) { return Js.Throw(e.Message); }
        };
        keep.Add(f);
        IntPtr fn; Js.Check(Js.JsCreateFunction(f, IntPtr.Zero, out fn), "JsCreateFunction " + name);
        Js.Set(obj, name, fn);
    }

    // The final path with every link resolved, like Node's fs.realpathSync.
    [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
    static extern IntPtr CreateFileW(string name, uint access, uint share, IntPtr security, uint disposition, uint flags, IntPtr template);
    [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
    static extern uint GetFinalPathNameByHandleW(IntPtr handle, StringBuilder path, uint size, uint flags);
    [DllImport("kernel32.dll")] static extern bool CloseHandle(IntPtr handle);
    static string RealPath(string p)
    {
        const uint FILE_SHARE_ALL = 7, OPEN_EXISTING = 3, FILE_FLAG_BACKUP_SEMANTICS = 0x02000000;
        IntPtr h = CreateFileW(Path.GetFullPath(p), 0, FILE_SHARE_ALL, IntPtr.Zero, OPEN_EXISTING, FILE_FLAG_BACKUP_SEMANTICS, IntPtr.Zero);
        if (h == new IntPtr(-1)) throw new IOException("ENOENT: no such file or directory, realpath '" + p + "'");
        try
        {
            StringBuilder sb = new StringBuilder(1024);
            uint n = GetFinalPathNameByHandleW(h, sb, (uint)sb.Capacity, 0);
            if (n == 0 || n >= sb.Capacity) throw new IOException("realpath failed for '" + p + "'");
            string s = sb.ToString();
            if (s.StartsWith(@"\\?\UNC\")) return @"\\" + s.Substring(8);
            if (s.StartsWith(@"\\?\")) return s.Substring(4);
            return s;
        }
        finally { CloseHandle(h); }
    }

    static string Json(string s)
    {
        StringBuilder b = new StringBuilder("\"");
        foreach (char c in s)
        {
            if (c == '"' || c == '\\') b.Append('\\').Append(c);
            else if (c < 0x20) b.Append("\\u").Append(((int)c).ToString("x4"));
            else b.Append(c);
        }
        return b.Append('"').ToString();
    }
    static double Ms(DateTime t) { return (t.ToUniversalTime() - new DateTime(1970, 1, 1, 0, 0, 0, DateTimeKind.Utc)).TotalMilliseconds; }

    static IntPtr MakeHost()
    {
        IntPtr h; Js.Check(Js.JsCreateObject(out h), "JsCreateObject");
        Define(h, "lurDir", (a, n) => Js.Str(lurDir));
        Define(h, "args", (a, n) =>
        {
            StringBuilder b = new StringBuilder("[");
            for (int i = 0; i < scriptArgs.Length; i++) { if (i > 0) b.Append(','); b.Append(Json(scriptArgs[i])); }
            return Js.Str(b.Append(']').ToString());
        });
        Define(h, "version", (a, n) => Js.Str("chakra.dll (JsRT), .NET " + Environment.Version));
        Define(h, "cwd", (a, n) => Js.Str(Directory.GetCurrentDirectory()));
        Define(h, "env", (a, n) => { string v = Environment.GetEnvironmentVariable(ArgStr(a, n, 0)); return v == null ? Js.Undefined() : Js.Str(v); });
        Define(h, "randomHex", (a, n) =>
        {
            double count; Js.JsNumberToDouble(Arg(a, n, 0), out count);
            byte[] bytes = new byte[Math.Max(1, Math.Min(64, (int)count))];
            using (RandomNumberGenerator r = RandomNumberGenerator.Create()) r.GetBytes(bytes);
            return Js.Str(BitConverter.ToString(bytes).Replace("-", "").ToLowerInvariant());
        });
        Define(h, "print", (a, n) => { byte[] b = Utf8.GetBytes(ArgStr(a, n, 0)); stdout.Write(b, 0, b.Length); stdout.Flush(); return Js.Undefined(); });
        Define(h, "printErr", (a, n) => { Console.Error.Write(ArgStr(a, n, 0)); return Js.Undefined(); });
        Define(h, "exit", (a, n) =>
        {
            double code = 0; Js.JsNumberToDouble(Arg(a, n, 0), out code);
            stdout.Flush(); Environment.Exit((int)code); return Js.Undefined();
        });
        Define(h, "realpath", (a, n) => Js.Str(RealPath(ArgStr(a, n, 0))));
        Define(h, "exists", (a, n) => { string p = ArgStr(a, n, 0); return Js.Bool(File.Exists(p) || Directory.Exists(p)); });
        Define(h, "stat", (a, n) =>
        {
            string p = ArgStr(a, n, 0);
            if (File.Exists(p)) { FileInfo f = new FileInfo(p); return Js.Str("{\"file\":true,\"dir\":false,\"size\":" + f.Length + ",\"mtimeMs\":" + Ms(f.LastWriteTimeUtc).ToString(System.Globalization.CultureInfo.InvariantCulture) + "}"); }
            if (Directory.Exists(p)) { DirectoryInfo d = new DirectoryInfo(p); return Js.Str("{\"file\":false,\"dir\":true,\"size\":0,\"mtimeMs\":" + Ms(d.LastWriteTimeUtc).ToString(System.Globalization.CultureInfo.InvariantCulture) + "}"); }
            return Js.Null();
        });
        Define(h, "readText", (a, n) => Js.Str(File.ReadAllText(ArgStr(a, n, 0), Utf8)));
        Define(h, "readBase64", (a, n) => Js.Str(Convert.ToBase64String(File.ReadAllBytes(ArgStr(a, n, 0)))));
        Define(h, "list", (a, n) =>
        {
            StringBuilder b = new StringBuilder("[");
            bool first = true;
            foreach (string e in Directory.GetFileSystemEntries(ArgStr(a, n, 0)))
            {
                bool dir = Directory.Exists(e);
                if (!first) b.Append(','); first = false;
                b.Append("{\"name\":").Append(Json(Path.GetFileName(e))).Append(",\"dir\":").Append(dir ? "true" : "false").Append(",\"file\":").Append(dir ? "false" : "true").Append('}');
            }
            return Js.Str(b.Append(']').ToString());
        });
        Define(h, "writeText", (a, n) => { File.WriteAllText(ArgStr(a, n, 0), ArgStr(a, n, 1), Utf8); return Js.Undefined(); });
        Define(h, "rename", (a, n) =>
        {
            string from = ArgStr(a, n, 0), to = ArgStr(a, n, 1);
            if (File.Exists(to)) File.Replace(from, to, null); else File.Move(from, to);
            return Js.Undefined();
        });
        Define(h, "mkdirp", (a, n) => { Directory.CreateDirectory(ArgStr(a, n, 0)); return Js.Undefined(); });
        // Compile one script (a module wrapper) and return its value: the wrapper function.
        Define(h, "compile", (a, n) =>
        {
            IntPtr result;
            int code = Js.JsRunScript(ArgStr(a, n, 0), (IntPtr)(sourceContext++), ArgStr(a, n, 1), out result);
            if (code == Js.NoError) return result;
            IntPtr ex; Js.JsGetAndClearException(out ex);
            return Js.Throw(ArgStr(a, n, 1) + ": " + (ex != IntPtr.Zero ? Js.ToStr(ex) : "JsErrorCode 0x" + code.ToString("X")));
        });
        return h;
    }

    static void Report(int code, string where)
    {
        if (code == Js.NoError) return;
        IntPtr ex; string text = "JsErrorCode 0x" + code.ToString("X");
        if ((code == Js.ScriptException || code == Js.ScriptCompile) && Js.JsGetAndClearException(out ex) == Js.NoError)
        {
            text = Js.ToStr(ex);
            try { text = Js.ToStr(Js.Get(ex, "stack")); } catch (Exception) { }
        }
        Console.Error.WriteLine("lur (chakra host): " + where + ": " + text);
    }

    static void RunJobs()
    {
        while (jobs.Count > 0)
        {
            IntPtr job = jobs.Dequeue(), result; uint rc;
            Report(Js.JsCallFunction(job, new IntPtr[] { Js.Undefined() }, 1, out result), "promise job");
            Js.JsRelease(job, out rc);
        }
    }

    static IntPtr global;
    static void Call(string name, params string[] args)
    {
        IntPtr fn = Js.Get(global, name), result;
        IntPtr[] argv = new IntPtr[args.Length + 1];
        argv[0] = Js.Undefined();
        for (int i = 0; i < args.Length; i++) argv[i + 1] = Js.Str(args[i]);
        Report(Js.JsCallFunction(fn, argv, (ushort)argv.Length, out result), name);
        RunJobs();
    }

    static int Main(string[] args)
    {
        if (args.Length < 1) { Console.Error.WriteLine("usage: LurHost.exe <Lur folder> [lur options]"); return 2; }
        lurDir = Path.GetFullPath(args[0]).TrimEnd('\\');
        scriptArgs = new string[args.Length - 1];
        Array.Copy(args, 1, scriptArgs, 0, scriptArgs.Length);
        stdout = Console.OpenStandardOutput();
        Console.OutputEncoding = Utf8;
        TextReader stdin = new StreamReader(Console.OpenStandardInput(), Utf8);

        IntPtr runtime, context;
        try
        {
            Js.Check(Js.JsCreateRuntime(0, IntPtr.Zero, out runtime), "JsCreateRuntime");
        }
        catch (DllNotFoundException)
        {
            Console.Error.WriteLine("lur (chakra host): chakra.dll was not found on this Windows; use Node.js (bin/lur.js) instead.");
            return 3;
        }
        Js.Check(Js.JsCreateContext(runtime, out context), "JsCreateContext");
        Js.Check(Js.JsSetCurrentContext(context), "JsSetCurrentContext");
        onJob = delegate (IntPtr task, IntPtr state) { uint rc; Js.JsAddRef(task, out rc); jobs.Enqueue(task); };
        Js.Check(Js.JsSetPromiseContinuationCallback(onJob, IntPtr.Zero), "JsSetPromiseContinuationCallback");
        Js.Check(Js.JsGetGlobalObject(out global), "JsGetGlobalObject");
        Js.Set(global, "__host", MakeHost());

        string boot = Path.Combine(lurDir, @"host\windows\bootstrap.js");
        IntPtr ignored;
        int code = Js.JsRunScript(File.ReadAllText(boot, Utf8), (IntPtr)(sourceContext++), boot, out ignored);
        if (code != Js.NoError) { Report(code, "bootstrap.js"); return 2; }
        RunJobs();

        string line;
        while ((line = stdin.ReadLine()) != null)
        {
            if (line.Length > 0) Call("__lur_line", line);
        }
        Call("__lur_close");
        stdout.Flush();
        Js.JsSetCurrentContext(IntPtr.Zero);
        Js.JsDisposeRuntime(runtime);
        return 0;
    }
}
