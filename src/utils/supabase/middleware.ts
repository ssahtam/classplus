// 📌 หน้าที่: ตัวช่วยอัปเดตและตรวจสอบสถานะตัวตน (Session) ของผู้ใช้ร่วมกับ Middleware
import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'

const BLOCKED_CLONER_USER_AGENTS =
  /HTTrack|WebCopier|SiteSucker|Teleport|Offline Explorer|WebZIP|Wget|Scrapy|python-requests|aiohttp|Go-http-client|libwww-perl|Mechanize|PhantomJS|HeadlessChrome|Playwright|Puppeteer|Selenium|Cypress|GPTBot|ClaudeBot|CCBot|Bytespider|Diffbot|Omgilibot/i

export async function updateSession(request: NextRequest) {
  const pathname = request.nextUrl.pathname
  const userAgent = request.headers.get('user-agent') || ''

  // 🛡️ 0.1 บล็อกการดึงไฟล์ Source Map (.map) ทุกชนิดเพื่อป้องกันการถอดรหัสโค้ดต้นฉบับ (Reverse Engineering)
  if (pathname.endsWith('.map')) {
    return new NextResponse('Not Found', { status: 404 })
  }

  // 🛡️ 0.2 บล็อกเครื่องมือดูดเว็บไซต์ / สกิลโคลนเว็บ / บอท Scraper อัตโนมัติตั้งแต่วงนอก (Edge Middleware)
  if (BLOCKED_CLONER_USER_AGENTS.test(userAgent)) {
    return NextResponse.json(
      {
        error: 'FORBIDDEN_AUTOMATED_TOOL',
        message: 'ตรวจพบเครื่องมือคัดลอกเว็บไซต์หรือบอทอัตโนมัติ ระบบปฏิเสธการเข้าถึง',
      },
      { status: 403 }
    )
  }

  // 🛡️ 0.3 ป้องกันการยิง API จากภายนอกเว็บไซต์ (Cross-Origin API Scraping Protection)
  if (pathname.startsWith('/api/') && request.method === 'POST') {
    const secFetchSite = request.headers.get('sec-fetch-site')
    if (secFetchSite && secFetchSite !== 'same-origin' && secFetchSite !== 'same-site' && secFetchSite !== 'none') {
      return NextResponse.json(
        { error: 'CROSS_ORIGIN_FORBIDDEN', message: 'ไม่อนุญาตให้เรียกใช้ API จากภายนอกระบบ' },
        { status: 403 }
      )
    }
  }

  let supabaseResponse = NextResponse.next({
    request,
  })

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll()
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value))
          supabaseResponse = NextResponse.next({
            request,
          })
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          )
        },
      },
    }
  )

  const {
    data: { user: realUser },
  } = await supabase.auth.getUser()

  const isDevSession =
    process.env.NODE_ENV !== 'production' &&
    request.cookies.get('dev_session')?.value === 'true'

  const user =
    realUser ||
    (isDevSession
      ? ({
          id: 'dev-user-id',
          email: 'dev@classplus.app',
          app_metadata: {},
          user_metadata: { full_name: 'คุณครูทดสอบระบบ' },
          aud: 'authenticated',
          created_at: new Date().toISOString(),
        } as unknown as import('@supabase/supabase-js').User)
      : null)

  // ล้างคุกกี้ guest_mode เก่าทิ้ง ป้องกันการค้างในเบราว์เซอร์
  if (request.cookies.has('guest_mode')) {
    supabaseResponse.cookies.set('guest_mode', '', { path: '/', maxAge: 0 })
  }

  // 🛡️ 0.4 ความปลอดภัยขั้นสูงสุด: ศูนย์จัดการระบบแอดมิน (/dashboard/admin/*)
  if (pathname.startsWith('/dashboard/admin')) {
    if (!user) {
      const url = request.nextUrl.clone()
      url.pathname = '/login'
      url.searchParams.set('redirectTo', pathname)
      return NextResponse.redirect(url)
    }

    const adminEmails = (process.env.ADMIN_EMAILS || '')
      .split(',')
      .map((e) => e.trim().toLowerCase())
      .filter(Boolean)

    // บัญชีที่ไม่มีอีเมล (เช่น phone/anonymous) ไม่ใช่แอดมิน
    if (!user.email || !adminEmails.includes(user.email.toLowerCase())) {
      const url = request.nextUrl.clone()
      url.pathname = '/dashboard'
      url.searchParams.set('error', 'unauthorized_admin')
      return NextResponse.redirect(url)
    }
  }

  // 1. ถ้าผู้ใช้เข้าสู่ระบบแล้ว และพยายามเข้าหน้า /login หรือ /register ให้ส่งไปยัง /dashboard ทันที
  if (user && (pathname === '/login' || pathname === '/register')) {
    const url = request.nextUrl.clone()
    url.pathname = '/dashboard'
    return NextResponse.redirect(url)
  }

  const isPublicRoute =
    pathname.startsWith('/login') ||
    pathname.startsWith('/register') ||
    pathname.startsWith('/forgot-password') ||
    pathname.startsWith('/update-password') ||
    pathname.startsWith('/auth') ||
    pathname.startsWith('/student') ||
    pathname.startsWith('/join') ||
    pathname.startsWith('/play') ||
    pathname.startsWith('/quiz') ||
    pathname.startsWith('/leave') ||
    pathname.startsWith('/link') ||
    pathname === '/showcase' || // หน้าตัวอย่างการใช้งาน (ภาพนิ่ง ไม่มีข้อมูล) — ปุ่ม "ดูตัวอย่างการใช้งาน" บนหน้าแรก
    pathname === '/research' || // หน้าอธิบายการเก็บสถิติวิจัย (PDPA) — ต้องอ่านได้ก่อนสมัคร
    pathname.startsWith('/api/') ||
    pathname === '/' ||
    pathname.startsWith('/_next') ||
    pathname.includes('.')

  // 2. ป้องกัน API ฝั่ง AI (เฉพาะผู้ที่เข้าสู่ระบบจริง) — ห้ามเชื่อคุกกี้ vip_active ที่ client ตั้งเองได้
  if (!user && (pathname.startsWith('/api/ai-lesson-plan') || pathname.startsWith('/api/ai/'))) {
    return NextResponse.json(
      { error: 'ฟีเจอร์ AI เปิดให้ใช้งานเฉพาะคุณครูที่เข้าสู่ระบบแล้วเท่านั้น กรุณาสมัครหรือเข้าสู่ระบบ' },
      { status: 401 }
    )
  }

  // 3. บังคับสมัครสมาชิก / เข้าสู่ระบบก่อนเข้า Dashboard และฟังก์ชันครูทุกกรณี (ไม่มีบัญชีทดลองแล้ว)
  if (!user && !isPublicRoute) {
    const url = request.nextUrl.clone()
    url.pathname = '/login'
    url.searchParams.set('redirectTo', pathname)
    return NextResponse.redirect(url)
  }

  return supabaseResponse
}
