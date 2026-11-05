"""Uji seluruh endpoint backend HRIS Lite per peran."""
import json
import urllib.request
import urllib.error

BASE = "http://localhost:5181/api"
CREDS = {
    "admin": ("admin@demo-indonesia.co.id", "Admin123!"),
    "manager": ("manager@demo-indonesia.co.id", "Manager123!"),
    "employee": ("karyawan@demo-indonesia.co.id", "Karyawan123!"),
}

results = []


def call(method, path, token=None, body=None, expect=200, label=""):
    url = BASE + path
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(url, data=data, method=method)
    req.add_header("Content-Type", "application/json")
    if token:
        req.add_header("Authorization", f"Bearer {token}")
    try:
        with urllib.request.urlopen(req) as res:
            status, payload = res.status, json.loads(res.read() or b"null")
    except urllib.error.HTTPError as e:
        status, payload = e.code, json.loads(e.read() or b"null")
    except Exception as e:  # noqa: BLE001
        status, payload = 0, str(e)
    ok = status == expect
    results.append((ok, f"{method:6} {path:52} expect={expect} got={status}", label, payload))
    return payload


def login(role):
    email, password = CREDS[role]
    p = call("POST", "/auth/login", body={"email": email, "password": password}, expect=200, label="login")
    return p["accessToken"]


tokens = {r: login(r) for r in CREDS}
admin, manager, employee = tokens["admin"], tokens["manager"], tokens["employee"]

# --- auth ---
call("GET", "/auth/login", token=admin, expect=404, label="route guard")
call("POST", "/auth/login", body={"email": "admin@demo-indonesia.co.id", "password": "salah"}, expect=401)
call("POST", "/auth/login", body={"email": "bukan@email.com", "password": "x"}, expect=401)
call("GET", "/bootstrap", expect=401)
call("GET", "/bootstrap", token="token-palsu", expect=401)

# --- bootstrap ---
boot = call("GET", "/bootstrap", token=admin, expect=200)
call("GET", "/bootstrap", token=manager, expect=200)
call("GET", "/bootstrap", token=employee, expect=200)

# --- employees ---
call("GET", "/employees", token=admin, expect=200)
call("GET", "/employees", token=manager, expect=200)
call("GET", "/employees", token=employee, expect=200)
call("GET", "/employees/EMP-0001", token=admin, expect=200)
call("GET", "/employees/EMP-9999", token=admin, expect=404)
call("GET", "/employees/EMP-0001", token=employee, expect=403)
new_emp = {
    "name": "Uji Otomatis", "position": "QA Engineer", "department": "IT",
    "email": "uji.otomatis@demo.co.id", "basicSalary": 7000000,
    "joinDate": "2026-11-01", "allowances": [{"label": "Transport", "amount": 500000}],
    "phone": "081200000000", "bankAccount": "1234567890", "bankName": "BCA",
    "gender": "L", "address": "Jakarta", "status": "active", "employmentType": "Tetap",
    "photoSeed": "Uji",
}
created = call("POST", "/employees", token=admin, body=new_emp, expect=201)
emp_id = created["id"] if isinstance(created, dict) else None
call("POST", "/employees", token=manager, body=new_emp, expect=403)
call("POST", "/employees", token=admin, body={"name": "X"}, expect=422)
call("PATCH", f"/employees/{emp_id}", token=admin, body={"position": "Senior QA"}, expect=200)
call("PATCH", f"/employees/{emp_id}", token=admin, body={"basicSalary": -5}, expect=422)
call("POST", f"/employees/{emp_id}/status", token=admin, body={"status": "inactive"}, expect=200)
call("POST", f"/employees/{emp_id}/status", token=admin, body={"status": "active"}, expect=200)
call("POST", f"/employees/{emp_id}/status", token=manager, body={"status": "inactive"}, expect=403)

# --- attendance ---
call("GET", "/attendance", token=admin, expect=200)
call("GET", "/attendance?period=2026-11&status=izin", token=admin, expect=200)
call("GET", "/attendance?employeeId=EMP-0001", token=admin, expect=200)
call("GET", "/attendance", token=employee, expect=200)
att = call("POST", "/attendance", token=admin, body={
    "employeeId": emp_id, "date": "2026-11-03", "status": "hadir",
    "checkIn": "2026-11-03T08:00:00+07:00", "checkOut": "2026-11-03T17:00:00+07:00",
    "workMinutes": 480, "overtimeMinutes": 0, "location": "Kantor Pusat",
}, expect=201)
att_id = att["id"]
call("POST", "/attendance", token=admin, body={
    "employeeId": emp_id, "date": "2026-11-03", "status": "hadir",
    "workMinutes": 480, "overtimeMinutes": 0,
}, expect=409)
call("POST", "/attendance", token=admin, body={
    "employeeId": emp_id, "date": "03-11-2026", "status": "hadir",
    "workMinutes": 0, "overtimeMinutes": 0,
}, expect=422)
call("PATCH", f"/attendance/{att_id}", token=admin, body={"status": "terlambat", "workMinutes": 450}, expect=200)
call("POST", f"/attendance/{att_id}/approval", token=manager, body={"approved": True}, expect=200)
call("POST", f"/attendance/{att_id}/approval", token=employee, body={"approved": True}, expect=403)
call("PATCH", "/attendance/ATT-TIDAK-ADA", token=admin, body={"status": "izin"}, expect=404)

# --- payroll ---
call("GET", "/payroll", token=admin, expect=200)
call("GET", "/payroll", token=manager, expect=200)
call("GET", "/payroll", token=employee, expect=403)
call("GET", "/payroll/PAY-2026-10", token=admin, expect=200)
call("GET", "/payroll/PAY-TIDAK-ADA", token=admin, expect=404)
call("POST", "/payroll/generate", token=admin, body={"period": "2026-08"}, expect=201)
call("POST", "/payroll/generate", token=admin, body={"period": "2026-08"}, expect=409)
call("POST", "/payroll/generate", token=admin, body={"period": "agustus"}, expect=422)
call("PATCH", "/payroll/PAY-2026-08/status", token=admin, body={"status": "reviewed"}, expect=200)
call("PATCH", "/payroll/PAY-2026-08/status", token=admin, body={"status": "processed"}, expect=200)
call("PATCH", "/payroll/PAY-2026-08/status", token=admin, body={"status": "paid"}, expect=200)
call("PATCH", "/payroll/PAY-2026-08/status", token=admin, body={"status": "salah"}, expect=422)
call("PATCH", "/payroll/PAY-2026-08/lines/EMP-0001", token=admin,
     body={"bonus": 500000, "deductions": [{"label": "Koreksi", "amount": 100000}]}, expect=200)

# --- settings ---
call("GET", "/settings/company", token=admin, expect=200)
call("GET", "/settings/company", token=manager, expect=403)
call("PATCH", "/settings/company", token=admin, body={
    "name": "PT Demo Indonesia", "legalName": "PT Demo Indonesia (Demo Environment)",
    "logo": None, "address": "Jl. Jenderal Sudirman Kav. 52-53", "city": "Jakarta Selatan",
    "phone": "(021) 5000-1234", "email": "hr@demo-indonesia.co.id", "website": "www.demo-indonesia.co.id",
}, expect=200)
call("GET", "/settings/schedule", token=admin, expect=200)
call("PATCH", "/settings/schedule", token=admin, body={
    "workingDays": [1, 2, 3, 4, 5], "checkIn": "08:00", "checkOut": "17:00",
    "lateThreshold": "08:00", "breakMinutes": 60,
}, expect=200)
call("PATCH", "/settings/schedule", token=admin, body={"workingDays": [1], "checkIn": "8", "checkOut": "17:00", "lateThreshold": "08:00", "breakMinutes": 60}, expect=422)
call("GET", "/settings/payroll-config", token=admin, expect=200)
call("PATCH", "/settings/payroll-config", token=admin, body={
    "overtimeHourly": 0, "lateDeductionPerHour": 15000, "alphaDeductionPerDay": 500000,
    "bpjsKesehatanRate": 4, "bpjsKetenagakerjaanRate": 2, "pph21Rate": 0, "pph21Threshold": 60000000,
}, expect=200)
call("PATCH", "/settings/payroll-config", token=admin, body={"bpjsKesehatanRate": 500}, expect=422)

# --- reports, audit, users ---
call("GET", "/reports/attendance-summary?period=2026-11", token=admin, expect=200)
call("GET", "/reports/attendance-summary", token=manager, expect=200)
call("GET", "/reports/payroll-summary", token=admin, expect=200)
call("GET", "/reports/payroll-summary?period=2026-11", token=manager, expect=200)
call("GET", "/reports/attendance-summary", token=employee, expect=403)
call("GET", "/audit?limit=10", token=admin, expect=200)
call("GET", "/audit", token=manager, expect=403)
call("GET", "/users", token=admin, expect=200)
call("GET", "/users", token=employee, expect=403)

# --- refresh + logout ---
req = urllib.request.Request(BASE + "/auth/refresh", data=b"{}", method="POST")
req.add_header("Content-Type", "application/json")
try:
    with urllib.request.urlopen(req) as res:
        refresh_status = res.status
except urllib.error.HTTPError as e:
    refresh_status = e.code
results.append((refresh_status == 401, f"POST   /auth/refresh (tanpa cookie) expect=401 got={refresh_status}", "", None))
call("POST", "/auth/logout", token=admin, expect=200)

failed = [r for r in results if not r[0]]
for ok, line, label, payload in results:
    if not ok:
        print("GAGAL ", line, "|", label, "|", json.dumps(payload)[:160] if payload else "")
print(f"\n{len(results) - len(failed)}/{len(results)} endpoint lulus")
if not failed:
    print("SEMUA ENDPOINT LULUS")

# --- bersihkan artefak uji ---
import subprocess

sql = """
DELETE FROM payroll_lines WHERE run_id = 'PAY-2026-08';
DELETE FROM payroll_runs WHERE id = 'PAY-2026-08';
DELETE FROM attendance WHERE employee_id LIKE 'EMP-8%' AND date = '2026-11-03';
DELETE FROM employees WHERE email = 'uji.otomatis@demo.co.id';
DELETE FROM audit_log WHERE target IN ('PAY-2026-08') OR target LIKE 'EMP-8%';
"""
subprocess.run(["docker", "exec", "-i", "hris-postgres", "psql", "-U", "hris", "-d", "hris"], input=sql, text=True, capture_output=True)
print("artefak uji dibersihkan")
