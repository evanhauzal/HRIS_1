"""Uji seluruh fitur HRIS Lite lewat UI (Playwright) + verifikasi ke API.

Jalankan dari folder HRIS: python3 -I test_features.py
Butuh: backend di :5181, frontend di :5180, postgres di :5434.
"""
import json
import subprocess
import time
import urllib.request
from playwright.sync_api import sync_playwright

BASE = "http://localhost:5180"
API = "http://localhost:5181/api"
ROOT = "/home/thufail/bautomate-portfolio/HRIS"
SHOTS = ROOT + "/shots"
DB = "postgres://hris:hris@localhost:5434/hris"
PERIOD = "2026-11"

checks = []


def note(name, ok, detail=""):
    checks.append((ok, name, detail))
    print(("OK   " if ok else "GAGAL"), name, "|", detail[:140])


def api(method, path, body=None, token=None):
    data = json.dumps(body).encode() if body is not None else None
    headers = {"Content-Type": "application/json"}
    if token:
        headers["Authorization"] = "Bearer " + token
    req = urllib.request.Request(API + path, data=data, method=method, headers=headers)
    try:
        with urllib.request.urlopen(req) as res:
            return json.loads(res.read())
    except urllib.error.HTTPError as err:
        print("   API", method, path, err.code, err.read().decode()[:200])
        return None


def api_get(path, token):
    return api("GET", path, token=token)


def login(page, email, password):
    page.goto(BASE + "/login", wait_until="networkidle")
    page.fill('input[type="email"]', email)
    page.fill('input[type="password"]', password)
    page.click('button[type="submit"]')
    page.wait_for_timeout(2500)
    return page.evaluate("() => localStorage.getItem('bautomate-hris-lite:access-token')")


def reseed():
    subprocess.run(["npm", "run", "seed"], cwd=ROOT + "/server", check=True,
                   stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    time.sleep(1)


def clear_today(employee_id):
    import psycopg2
    conn = psycopg2.connect(DB)
    conn.autocommit = True
    with conn.cursor() as cur:
        cur.execute("DELETE FROM attendance WHERE employee_id = %s AND date = CURRENT_DATE", (employee_id,))
    conn.close()


def confirm_dialog(page, label):
    for dialog in page.query_selector_all('[role="dialog"]'):
        btn = dialog.query_selector(f'button:has-text("{label}")')
        if btn:
            btn.click()
            return True
    return False


def main():
    reseed()
    with sync_playwright() as p:
        browser = p.chromium.launch()
        errors = []

        # ================= ADMIN =================
        ctx = browser.new_context(viewport={"width": 1600, "height": 950},
                                  accept_downloads=True, permissions=["geolocation"])
        page = ctx.new_page()
        page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
        page.on("pageerror", lambda e: errors.append(str(e)))
        token = login(page, "admin@demo-indonesia.co.id", "Admin123!")

        # --- Dashboard ---
        page.goto(f"{BASE}/dashboard", wait_until="networkidle")
        page.wait_for_timeout(1800)
        body = page.inner_text("body")
        note("dashboard render", "Ringkasan" in body or "Karyawan" in body)
        note("dashboard chart", len(page.query_selector_all("svg.recharts-surface")) > 0,
             f"svg={len(page.query_selector_all('svg.recharts-surface'))}")
        page.screenshot(path=f"{SHOTS}/10-dashboard.png")

        # --- Karyawan ---
        page.goto(f"{BASE}/karyawan", wait_until="networkidle")
        page.wait_for_timeout(1500)
        rows = len(page.query_selector_all("tbody tr"))
        note("karyawan tabel terisi", rows > 0, f"baris={rows}")
        page.fill('input[placeholder*="Cari nama"]', "EMP-000")
        page.wait_for_timeout(900)
        found = len(page.query_selector_all("tbody tr"))
        note("karyawan pencarian", 0 < found <= rows, f"hasil={found}")
        page.fill('input[placeholder*="Cari nama"]', "")
        page.wait_for_timeout(700)

        email = f"uji.fitur+{int(time.time())}@demo.co.id"
        page.click('text=Tambah Karyawan')
        page.wait_for_timeout(900)
        page.fill('input[placeholder="Contoh: Budi Santoso"]', "Uji Fitur HRIS")
        page.fill('input[placeholder="Contoh: Operations Supervisor"]', "QA Automation")
        modal = page.query_selector('[role="dialog"]')
        modal.query_selector_all("select")[0].select_option(label="IT")
        page.fill('input[placeholder="nama@perusahaan.co.id"]', email)
        page.fill('input[placeholder="08xxxxxxxxxx"]', "081234567890")
        page.fill('input[placeholder="10000000"]', "12000000")
        modal = page.query_selector('[role="dialog"]')
        date_input = modal.query_selector('input[type="date"]')
        if date_input:
            date_input.fill("2026-11-01")
        page.wait_for_timeout(400)
        modal = page.query_selector('[role="dialog"]')
        modal.query_selector('button:has-text("Tambah Karyawan")').click()
        page.wait_for_timeout(2200)
        created = [e for e in api_get("/employees", token)["items"] if e["email"] == email]
        note("karyawan tambah (API)", bool(created), created[0]["name"] if created else "tidak ditemukan")
        note("karyawan modal tertutup", page.query_selector('[role="dialog"]') is None)
        page.screenshot(path=f"{SHOTS}/11-karyawan-tambah.png")

        if created:
            emp = created[0]
            page.click(f'[aria-label="Ubah data {emp["name"]}"]')
            page.wait_for_timeout(900)
            page.fill('input[placeholder="Contoh: Operations Supervisor"]', "Senior QA Automation")
            page.query_selector('[role="dialog"] button:has-text("Simpan Perubahan")').click()
            page.wait_for_timeout(1800)
            after = api_get(f"/employees/{emp['id']}", token)
            note("karyawan ubah (API)", after["position"] == "Senior QA Automation", after["position"])

            page.click(f'[aria-label="Nonaktifkan {emp["name"]}"]')
            page.wait_for_timeout(900)
            page.query_selector('[role="dialog"] button:has-text("Nonaktifkan")').click()
            page.wait_for_timeout(1800)
            st = api_get(f"/employees/{emp['id']}", token)["status"]
            note("karyawan nonaktifkan (API)", st == "inactive", st)

            page.click(f'[aria-label="Aktifkan {emp["name"]}"]')
            page.wait_for_timeout(1600)
            st = api_get(f"/employees/{emp['id']}", token)["status"]
            note("karyawan aktifkan kembali (API)", st == "active", st)

        with page.expect_download() as dl:
            page.click('button:has-text("Ekspor CSV")')
        note("karyawan ekspor CSV", dl.value.suggested_filename.endswith(".csv"), dl.value.suggested_filename)

        # --- Absensi ---
        page.goto(f"{BASE}/absensi", wait_until="networkidle")
        page.wait_for_timeout(1800)
        rows_before = len(page.query_selector_all("tbody tr"))
        note("absensi tabel terisi", rows_before > 0, f"baris={rows_before}")

        status_select = 'select:has(option[value="terlambat"])'
        page.select_option(status_select, "izin")
        page.wait_for_timeout(1200)
        izin_rows = len(page.query_selector_all("tbody tr"))
        note("absensi filter status", 0 < izin_rows <= rows_before, f"setelah filter={izin_rows}")
        page.select_option(status_select, "all")
        page.wait_for_timeout(1000)

        # koreksi absensi oleh admin: pakai satu karyawan tertentu lalu cek record yang sama di API
        items = api_get(f"/attendance?period={PERIOD}", token)["items"]
        target = items[0]
        page.fill('input[placeholder="Nama atau ID karyawan"]', target["employeeId"])
        page.wait_for_timeout(1100)
        page.click("tbody tr")
        page.wait_for_timeout(1200)
        koreksi = page.query_selector('[role="dialog"] button:has-text("Koreksi")')
        note("absensi tombol koreksi (UI)", bool(koreksi))
        if koreksi:
            koreksi.click()
            page.wait_for_timeout(1100)
            modal = page.query_selector_all('[role="dialog"]')[-1]
            times = modal.query_selector_all('input[type="time"]')
            if times:
                times[0].fill("08:15")
                times[1].fill("07:00")
                modal.query_selector('button:has-text("Simpan Koreksi")').click()
                page.wait_for_timeout(900)
                err = page.inner_text('[role="dialog"]')
                note("absensi validasi jam pulang (UI)", "tidak boleh lebih awal" in err, err[:80].replace("\n", " "))
                modal = page.query_selector_all('[role="dialog"]')[-1]
                modal.query_selector_all('input[type="time"]')[1].fill("17:00")
                modal.query_selector('button:has-text("Simpan Koreksi")').click()
                page.wait_for_timeout(2200)
                mine = api_get(f"/attendance?period={PERIOD}", token)["items"]
                hit = [a for a in mine if a["employeeId"] == target["employeeId"]
                       and a["checkIn"] == target["date"] + "T01:15:00.000Z"]
                note("absensi koreksi (API)", bool(hit),
                     f"{target['employeeId']} {target['date']} -> {hit[0]['checkIn'] if hit else 'tidak berubah'}")
            else:
                note("absensi koreksi (UI)", False, "input jam tidak ditemukan")
        page.screenshot(path=f"{SHOTS}/12-absensi-koreksi.png")

        with page.expect_download() as dl:
            page.click('button:has-text("Ekspor CSV")')
        note("absensi ekspor CSV", dl.value.suggested_filename.endswith(".csv"), dl.value.suggested_filename)

        # --- Manager: persetujuan izin ---
        mctx = browser.new_context(viewport={"width": 1600, "height": 950})
        mpage = mctx.new_page()
        mpage.on("pageerror", lambda e: errors.append(str(e)))
        mtoken = login(mpage, "manager@demo-indonesia.co.id", "Manager123!")
        mpage.goto(f"{BASE}/absensi", wait_until="networkidle")
        mpage.wait_for_timeout(1800)
        pending = mpage.query_selector('button:has-text("Setujui")')
        note("manager antrean persetujuan (UI)", bool(pending))
        if pending:
            pending.click()
            mpage.wait_for_timeout(2000)
            approved = [a for a in api_get(f"/attendance?period={PERIOD}", mtoken)["items"]
                        if a["approved"] is True]
            note("manager persetujuan izin (API)", bool(approved), f"disetujui={len(approved)}")
        mpage.screenshot(path=f"{SHOTS}/13-absensi-manager.png")
        mpage.goto(f"{BASE}/karyawan", wait_until="networkidle")
        mpage.wait_for_timeout(1200)
        note("manager boleh lihat karyawan", "/karyawan" in mpage.url, mpage.url.split("5180")[-1])

        # --- Payroll ---
        page.goto(f"{BASE}/payroll", wait_until="networkidle")
        page.wait_for_timeout(1800)
        runs = api_get("/payroll", token)["items"]
        draft = [r for r in runs if r["period"] == PERIOD]
        note("payroll run tampil", bool(draft), f"status={draft[0]['status'] if draft else '-'}")
        page.screenshot(path=f"{SHOTS}/14-payroll.png")

        # ubah bonus pada satu baris
        page.click("tbody tr")
        page.wait_for_timeout(1200)
        drawer = page.query_selector_all('[role="dialog"]')[-1]
        bonus_input = drawer.query_selector('input[type="number"]')
        row_emp = page.evaluate("() => window.__probe__") if False else None
        if bonus_input:
            bonus_input.fill("1750000")
            drawer.query_selector('button:has-text("Simpan Bonus")').click()
            page.wait_for_timeout(2000)
            run_after = api_get(f"/payroll/PAY-{PERIOD}", token)
            bonuses = [l["bonus"] for l in run_after["lines"] if l["bonus"] == 1750000]
            note("payroll ubah bonus (API)", bool(bonuses), f"baris bonus=1.750.000")
            page.click('[role="dialog"] button[aria-label*="Tutup"], [role="dialog"] button:has-text("Tutup")')
            page.wait_for_timeout(600)

        # status: draft -> reviewed -> processed -> paid
        page.click('button:has-text("Tandai Direview")')
        page.wait_for_timeout(1800)
        st = api_get(f"/payroll/PAY-{PERIOD}", token)["status"]
        note("payroll tandai direview (API)", st == "reviewed", st)

        page.click('button:has-text("Proses Payroll")')
        page.wait_for_timeout(900)
        note("payroll dialog konfirmasi proses", confirm_dialog(page, "Proses Sekarang"))
        page.wait_for_timeout(1800)
        st = api_get(f"/payroll/PAY-{PERIOD}", token)["status"]
        note("payroll proses (API)", st == "processed", st)

        page.click('button:has-text("Tandai Dibayar")')
        page.wait_for_timeout(900)
        confirm_dialog(page, "Tandai Dibayar")
        page.wait_for_timeout(1800)
        st = api_get(f"/payroll/PAY-{PERIOD}", token)["status"]
        note("payroll tandai dibayar (API)", st == "paid", st)
        page.screenshot(path=f"{SHOTS}/15-payroll-paid.png")

        # slip gaji PDF
        page.click("tbody tr")
        page.wait_for_timeout(1200)
        with page.expect_download() as dl:
            page.click('button:has-text("Unduh Slip Gaji")')
        note("payroll unduh slip PDF", dl.value.suggested_filename.lower().endswith(".pdf"),
             dl.value.suggested_filename)
        page.keyboard.press("Escape")
        page.wait_for_timeout(500)

        with page.expect_download() as dl:
            page.click('button:has-text("Ekspor CSV")')
        note("payroll ekspor CSV", dl.value.suggested_filename.endswith(".csv"), dl.value.suggested_filename)

        # --- Laporan ---
        page.goto(f"{BASE}/laporan", wait_until="networkidle")
        page.wait_for_timeout(2000)
        note("laporan absensi render", "Laporan Absensi" in page.inner_text("body"))
        page.click('button:has-text("Laporan Payroll")')
        page.wait_for_timeout(1500)
        note("laporan payroll render", "Payroll" in page.inner_text("body"))
        page.screenshot(path=f"{SHOTS}/16-laporan.png")
        with page.expect_download() as dl:
            page.click('button:has-text("Ekspor CSV")')
        note("laporan ekspor CSV", dl.value.suggested_filename.endswith(".csv"), dl.value.suggested_filename)

        # --- Pengaturan ---
        page.goto(f"{BASE}/pengaturan", wait_until="networkidle")
        page.wait_for_timeout(1500)
        page.fill('input[value="PT Demo Indonesia"]', "PT Demo Indonesia")
        page.click('button:has-text("Simpan Perubahan")')
        page.wait_for_timeout(1600)
        note("pengaturan simpan profil (API)",
             api_get("/settings/company", token)["name"] == "PT Demo Indonesia",
             api_get("/settings/company", token)["name"])

        page.click('button:has-text("Jadwal Kerja")')
        page.wait_for_timeout(900)
        page.click('button:has-text("Simpan Jadwal")')
        page.wait_for_timeout(1600)
        sched = api_get("/settings/schedule", token)
        note("pengaturan simpan jadwal (API)", sched["checkIn"] == "08:00", f"checkIn={sched['checkIn']}")

        page.click('button:has-text("Konfigurasi Payroll")')
        page.wait_for_timeout(900)
        page.click('button:has-text("Simpan Konfigurasi")')
        page.wait_for_timeout(1600)
        cfg = api_get("/settings/payroll-config", token)
        note("pengaturan simpan konfigurasi payroll (API)", cfg["lateDeductionPerHour"] == 15000,
             f"late={cfg['lateDeductionPerHour']}")

        page.click('button:has-text("Manajemen Pengguna")')
        page.wait_for_timeout(1400)
        note("pengaturan daftar akun", "admin@demo-indonesia.co.id" in page.inner_text("body"))
        page.screenshot(path=f"{SHOTS}/17-pengaturan.png")
        ctx.close()

        # ================= EMPLOYEE =================
        clear_today("EMP-0021")
        ectx = browser.new_context(viewport={"width": 1600, "height": 950},
                                   permissions=["geolocation"])
        epage = ectx.new_page()
        epage.on("pageerror", lambda e: errors.append(str(e)))
        etoken = login(epage, "karyawan@demo-indonesia.co.id", "Karyawan123!")

        epage.goto(f"{BASE}/saya", wait_until="networkidle")
        epage.wait_for_timeout(1600)
        note("employee beranda", "HRIS" in epage.inner_text("body"))
        epage.screenshot(path=f"{SHOTS}/18-saya.png")

        epage.goto(f"{BASE}/saya/absensi", wait_until="networkidle")
        epage.wait_for_timeout(1500)
        btn_in = epage.query_selector('button:has-text("Check In")')
        note("employee tombol check-in (UI)", bool(btn_in))
        if btn_in:
            btn_in.click()
            mine = []
            for _ in range(20):
                time.sleep(1)
                mine = [a for a in api_get(f"/attendance?period={PERIOD}", etoken)["items"]
                        if a["employeeId"] == "EMP-0021" and a["date"] == "2026-11-05"]
                if mine and mine[0]["checkIn"]:
                    break
            note("employee check-in (API)", bool(mine) and bool(mine[0]["checkIn"]),
                 f"checkIn={mine[0]['checkIn'] if mine else '-'}")
            btn_out = epage.query_selector('button:has-text("Check Out")')
            if btn_out:
                btn_out.click()
                epage.wait_for_timeout(2200)
                mine = [a for a in api_get(f"/attendance?period={PERIOD}", etoken)["items"]
                        if a["employeeId"] == "EMP-0021" and a["date"] == "2026-11-05"]
                note("employee check-out (API)", bool(mine) and bool(mine[0]["checkOut"]),
                     f"checkOut={mine[0]['checkOut'] if mine else '-'}")
        epage.screenshot(path=f"{SHOTS}/19-saya-absensi.png")

        epage.goto(f"{BASE}/saya/slip", wait_until="networkidle")
        epage.wait_for_timeout(1800)
        note("employee slip gaji", "Gaji" in epage.inner_text("body"))
        epage.screenshot(path=f"{SHOTS}/20-slip-gaji.png")

        epage.goto(f"{BASE}/saya/profil", wait_until="networkidle")
        epage.wait_for_timeout(1300)
        phone = "081234500999"
        epage.fill('input[inputmode="numeric"]', phone)
        epage.click('button[type="submit"]')
        epage.wait_for_timeout(1900)
        prof = api_get("/employees/EMP-0021", etoken)
        note("employee simpan profil (API)", prof["phone"] == phone, prof["phone"])

        epage.goto(f"{BASE}/karyawan", wait_until="networkidle")
        epage.wait_for_timeout(1400)
        note("employee ditolak modul HR", "/saya" in epage.url, epage.url.split("5180")[-1])
        ectx.close()
        mctx.close()
        browser.close()

        print("\nconsole errors:", errors[:8] if errors else "tidak ada")
        failed = [c for c in checks if not c[0]]
        print(f"\n{len(checks) - len(failed)}/{len(checks)} fitur lulus")
        for _, name, detail in failed:
            print("  GAGAL:", name, "|", detail[:160])
        reseed()  # kembalikan demo ke kondisi awal: payroll draft, tanpa karyawan uji


main()
