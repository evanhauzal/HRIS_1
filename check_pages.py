import sys
from playwright.sync_api import sync_playwright

BASE = "http://localhost:5180"
SHOTS = "/home/thufail/bautomate-portfolio/HRIS/shots"
PAGES = {
    "admin": [("/dashboard", "02-dashboard"), ("/karyawan", "03-karyawan"), ("/absensi", "04-absensi"),
              ("/payroll", "05-payroll"), ("/laporan", "06-laporan"), ("/pengaturan", "07-pengaturan")],
    "employee": [("/saya", "08-saya"), ("/saya/absensi", "09-saya-absensi"),
                 ("/saya/slip", "10-saya-slip"), ("/saya/profil", "11-saya-profil")],
    "manager": [("/dashboard", "12-manager-dashboard"), ("/laporan", "13-manager-laporan")],
}
CREDS = {
    "admin": ("admin@demo-indonesia.co.id", "Admin123!"),
    "employee": ("karyawan@demo-indonesia.co.id", "Karyawan123!"),
    "manager": ("manager@demo-indonesia.co.id", "Manager123!"),
}

def login(page, email, password):
    page.goto(BASE, wait_until="networkidle")
    page.fill('input[type="email"]', email)
    page.fill('input[type="password"]', password)
    page.click('button[type="submit"]')
    page.wait_for_timeout(2500)

def main():
    with sync_playwright() as p:
        browser = p.chromium.launch()
        errors = []
        for role, routes in PAGES.items():
            ctx = browser.new_context(viewport={"width": 1600, "height": 950})
            page = ctx.new_page()
            page.on("console", lambda m, r=role: errors.append(f"{r} [{m.type}] {m.text}") if m.type == "error" else None)
            page.on("pageerror", lambda e, r=role: errors.append(f"{r} [pageerror] {e}"))
            email, password = CREDS[role]
            login(page, email, password)
            for route, name in routes:
                page.goto(f"{BASE}{route}", wait_until="networkidle")
                page.wait_for_timeout(1200)
                body = page.inner_text("body")
                page.screenshot(path=f"{SHOTS}/{name}.png")
                bad = [w for w in ("Tidak dapat memuat", "Gagal memuat", "Terjadi kesalahan", "undefined", "NaN") if w in body]
                print(f"{role:9} {route:16} len={len(body):6} url={page.url.split('5180')[-1]:14} {'FLAG:' + str(bad) if bad else 'ok'}")
            ctx.close()
        browser.close()
        print("\nconsole errors:")
        for e in errors[:15]:
            print(" ", e)

main()
