// Abre um programa numa area de trabalho separada do Windows: a janela existe, mas nunca aparece na tela de quem usa o PC.
// Entrada padrao: "fechar" (mesmo pedido do botao X) e "minimizar". Sai com o codigo do programa.
using System; using System.Runtime.InteropServices; using System.Text; using System.Threading;
static class Oculto {
  [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)] struct SI { public int cb; public string r, desktop, titulo; public int x, y, l, a, cx, cy, cor, flags; public short mostrar, r2; public IntPtr r3, i, o, e; }
  [StructLayout(LayoutKind.Sequential)] struct PI { public IntPtr proc, fio; public int pid, tid; }
  delegate bool Cada(IntPtr h, IntPtr l);
  [DllImport("user32.dll", CharSet = CharSet.Unicode, SetLastError = true)] static extern IntPtr CreateDesktop(string n, IntPtr a, IntPtr b, int f, uint acesso, IntPtr s);
  [DllImport("user32.dll")] static extern bool EnumDesktopWindows(IntPtr d, Cada c, IntPtr l);
  [DllImport("user32.dll")] static extern int GetWindowThreadProcessId(IntPtr h, out int pid);
  [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetWindowText(IntPtr h, StringBuilder t, int n);
  [DllImport("user32.dll")] static extern bool PostMessage(IntPtr h, uint m, IntPtr w, IntPtr l);
  [DllImport("user32.dll")] static extern bool ShowWindowAsync(IntPtr h, int c);
  [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)] static extern bool CreateProcess(string a, StringBuilder c, IntPtr p, IntPtr t, bool h, int f, IntPtr e, string d, ref SI s, out PI i);
  [DllImport("kernel32.dll")] static extern uint WaitForSingleObject(IntPtr h, uint ms);
  [DllImport("kernel32.dll")] static extern bool GetExitCodeProcess(IntPtr h, out int c);
  static int Main(string[] a) {
    string nome = "concurso-teste-" + System.Diagnostics.Process.GetCurrentProcess().Id;
    IntPtr d = CreateDesktop(nome, IntPtr.Zero, IntPtr.Zero, 0, 0x10000000, IntPtr.Zero);
    if (d == IntPtr.Zero) { Console.Error.WriteLine("area de trabalho: " + Marshal.GetLastWin32Error()); return 90; } // nunca cai para a area visivel
    var s = new SI(); s.cb = Marshal.SizeOf(typeof(SI)); s.desktop = nome; PI p;
    if (!CreateProcess(null, new StringBuilder("\"" + a[0] + "\""), IntPtr.Zero, IntPtr.Zero, false, 0, IntPtr.Zero, null, ref s, out p)) { Console.Error.WriteLine("abrir: " + Marshal.GetLastWin32Error()); return 91; }
    Console.WriteLine(p.pid);
    var t = new Thread(() => { string l; while ((l = Console.ReadLine()) != null) { string o = l; int n = 0;
      EnumDesktopWindows(d, (h, x) => { int id; GetWindowThreadProcessId(h, out id); var t2 = new StringBuilder(200); GetWindowText(h, t2, 200); if (id == p.pid && IsWindowVisible(h) && t2.ToString() == "Projeto Concurso") { // as janelas auxiliares do sistema ficam de fora
        n++; if (o == "fechar") PostMessage(h, 0x10, IntPtr.Zero, IntPtr.Zero); else ShowWindowAsync(h, 6); } return true; }, IntPtr.Zero);
      Console.WriteLine(o + " " + n); } }); t.IsBackground = true; t.Start();
    WaitForSingleObject(p.proc, 0xFFFFFFFF); int c; GetExitCodeProcess(p.proc, out c); return c;
  }
}
