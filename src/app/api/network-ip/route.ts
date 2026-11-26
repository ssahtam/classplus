import { NextResponse } from 'next/server';
import os from 'os';

export const dynamic = 'force-dynamic';

export async function GET() {
  // ใช้เฉพาะตอนรันในเครื่อง (จอครูบน localhost สร้างลิงก์ Wi-Fi ให้มือถือ) — production ห้ามเปิดเผย IP ภายในเซิร์ฟเวอร์
  if (process.env.NODE_ENV === 'production') {
    return NextResponse.json({ lanIp: null, port: null, hasLanIp: false }, { status: 404 });
  }
  const nets = os.networkInterfaces();
  let lanIp: string | null = null;
  let fallbackIp: string | null = null;

  // Omega Invariant #13: Disambiguate real physical LAN/Wi-Fi adapter over virtual (WSL, Docker, VM)
  const isVirtualAdapter = (name: string) =>
    /virtual|vbox|vmware|wsl|docker|vethernet|loopback|tap|tun/i.test(name);

  for (const name of Object.keys(nets)) {
    const list = nets[name] || [];
    for (const net of list) {
      if ((net.family === 'IPv4' || (net as any).family === 4) && !net.internal) {
        if (!isVirtualAdapter(name) && !lanIp) {
          lanIp = net.address;
        } else if (!fallbackIp) {
          fallbackIp = net.address;
        }
      }
    }
  }

  const finalIp = lanIp || fallbackIp || '127.0.0.1';
  const activePort = Number(process.env.PORT) || 3000;

  return NextResponse.json({
    lanIp: finalIp,
    port: activePort,
    hasLanIp: Boolean(lanIp || fallbackIp)
  });
}
