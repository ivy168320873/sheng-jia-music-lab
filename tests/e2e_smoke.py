import http.server
import json
import math
import shutil
import socketserver
import struct
import tempfile
import threading
import wave
import zlib
from pathlib import Path
from playwright.sync_api import sync_playwright

DIST_DIR = Path(__file__).resolve().parent.parent / "dist"


def make_test_wav(path: Path, duration_sec: float = 35.0, sample_rate: int = 44100):
    """Create a clean stereo 16-bit WAV file (~-12 dBFS peak, passes streaming QC)."""
    n_frames = int(duration_sec * sample_rate)
    amp = int(32767 * 0.25)
    with wave.open(str(path), "wb") as wf:
        wf.setnchannels(2)
        wf.setsampwidth(2)
        wf.setframerate(sample_rate)
        # Generate 1 second chunk and repeat for speed
        one_sec = bytearray()
        for i in range(sample_rate):
            val = int(amp * math.sin(2.0 * math.pi * 220.0 * i / sample_rate))
            one_sec.extend(struct.pack("<hh", val, val))
        full_secs = int(duration_sec)
        for _ in range(full_secs):
            wf.writeframes(one_sec)
        rem = n_frames - full_secs * sample_rate
        if rem > 0:
            wf.writeframes(one_sec[: rem * 4])


def make_test_png(path: Path, size: int = 3000):
    """Create a valid solid 3000x3000 RGB PNG quickly using zlib compression."""
    row = b"\x00" + (b"\x1a\x2e\x3b" * size)
    raw = row * size

    def chunk(tag: bytes, data: bytes) -> bytes:
        return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF)

    ihdr = struct.pack(">IIBBBBB", size, size, 8, 2, 0, 0, 0)
    png = b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", ihdr) + chunk(b"IDAT", zlib.compress(raw, 1)) + chunk(b"IEND", b"")
    path.write_bytes(png)


class QuietHandler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(DIST_DIR), **kwargs)

    def log_message(self, format, *args):
        pass


def start_server():
    httpd = socketserver.TCPServer(("127.0.0.1", 0), QuietHandler)
    port = httpd.server_address[1]
    thread = threading.Thread(target=httpd.serve_forever, daemon=True)
    thread.start()
    return httpd, port


def run_e2e():
    assert DIST_DIR.exists(), "dist/ does not exist. Run npm run build first."
    httpd, port = start_server()
    base_url = f"http://127.0.0.1:{port}/"
    errors = []

    with tempfile.TemporaryDirectory() as td:
        td_path = Path(td)
        wav_path = td_path / "night_drive_master.wav"
        png_path = td_path / "cover_3000.png"
        make_test_wav(wav_path, duration_sec=35.0)
        make_test_png(png_path, size=1500)  # 1500x1500 square (warn, fast to decode)

        with sync_playwright() as p:
            browser = p.chromium.launch(executable_path=shutil.which("google-chrome") or shutil.which("chromium"), args=["--no-sandbox"])
            context = browser.new_context(viewport={"width": 1280, "height": 900}, accept_downloads=True)
            page = context.new_page()
            page.on("pageerror", lambda e: errors.append(f"PAGEERROR: {e}"))
            page.on("console", lambda m: errors.append(f"CONSOLE_ERR: {m.text}") if m.type == "error" else None)

            # Check PWA assets
            r_manifest = page.request.get(f"{base_url}manifest.webmanifest")
            assert r_manifest.status == 200, "manifest.webmanifest missing"
            assert "SHENG JIA MUSIC LAB" in r_manifest.text()
            r_sw = page.request.get(f"{base_url}sw.js")
            assert r_sw.status == 200, "sw.js missing"

            page.goto(base_url, wait_until="networkidle")
            assert "90 天原創音樂實驗" in page.locator("#view").inner_text()

            # 1. Create view: custom genre + multi-tool prompts
            page.get_by_role("button", name="開始創作企劃").click()
            page.get_by_role("button", name="舊版企劃工具").click()
            page.get_by_role("button", name="+ 新增自訂曲風", exact=True).click()
            page.locator("#mg-name").fill("午夜爵士")
            page.locator("#mg-en").fill("Midnight Jazz")
            page.locator("#mg-instrument").fill("muted trumpet, Rhodes electric piano, upright bass")
            page.locator("#mg-mood").fill("intimate rainy city twilight")
            page.get_by_role("button", name="建立自訂曲風").click()
            assert "午夜爵士" in page.locator("#view").inner_text()

            page.locator("#create-title").fill("Rainy Overpass V2")
            page.get_by_role("button", name="產生多平台創作企劃").click()
            assert "Compose a fully original instrumental" in page.locator("#output").inner_text()
            page.get_by_role("button", name="Suno 專用").click()
            assert "[Intro - Atmospheric Fade In]" in page.locator("#output").inner_text()
            page.get_by_role("button", name="Udio 專用").click()
            assert "midnight jazz" in page.locator("#output").inner_text().lower()
            page.get_by_role("button", name="加入作品曲庫").click()

            # 2. Library view: Audio QC + Cover QC + Takes + Streams
            assert "Rainy Overpass V2" in page.locator("#view").inner_text()
            page.locator("[data-upload-audio]").set_input_files(str(wav_path))
            page.wait_for_selector("#active-audio-player", timeout=10000)
            assert "LUFS" in page.locator("#active-audio-player").inner_text()

            page.locator("[data-upload-cover]").set_input_files(str(png_path))
            page.wait_for_function("document.querySelector('#view').innerText.includes('1500 × 1500')")

            page.locator("#edit-streams").fill("1250")
            page.get_by_role("button", name="儲存作品設定").click()

            page.get_by_role("button", name="版本 A/B 紀錄").click()
            page.locator("#take-label").fill("Take A - Warm Mix")
            page.get_by_role("button", name="+ 新增 A/B 生成版本").click()
            assert "Take A - Warm Mix" in page.locator("#view").inner_text()

            # 3. Release view: EP project + metadata + validation + sheet export
            page.locator("#main-nav button[data-nav='release']").click()
            page.get_by_role("button", name="+ 建立發行專案").click()
            page.locator("#mp-title").fill("Night Drive EP 01")
            page.get_by_role("button", name="建立專案").click()
            assert "Night Drive EP 01" in page.locator("#view").inner_text()

            # Validation gate check
            page.locator(".release-form [name=released]").check()
            page.get_by_role("button", name="儲存自查與發行資料").click()
            assert "需要完整 6 項自查" in page.locator("#toast").inner_text()

            page.locator(".release-form [name=isrc]").fill("QZ-TEST-26-00001")
            page.locator(".release-form [name=provider]").fill("Noiz Pro / 2026-12-23")
            page.locator(".release-form [name=license]").fill("Commercial distribution order #9981")
            for k in ["plan", "distribution", "original", "quality", "art", "policy"]:
                page.locator(f".release-form [name={k}]").check()
            page.locator(".release-form [name=date]").fill("2026-12-23")
            page.locator(".release-form [name=url]").fill("https://open.spotify.com/track/demo")
            page.get_by_role("button", name="儲存自查與發行資料").click()
            assert "6 / 6" in page.locator(".release-form").inner_text()

            with page.expect_download() as dl_sheet:
                page.get_by_role("button", name="匯出全部送審清單 (.md)").click()
            sheet_text = Path(dl_sheet.value.path()).read_text(encoding="utf-8")
            assert "QZ-TEST-26-00001" in sheet_text
            assert "Rainy Overpass V2" in sheet_text

            # 4. Promo view: SHENG JIA AUTO LAB pairing
            page.locator("#main-nav button[data-nav='promo']").click()
            page.locator("#promo-title").fill("深夜高架隔音實測（BGM：Rainy Overpass V2）")
            page.get_by_role("button", name="+ 加入推廣排程").click()
            assert "深夜高架隔音實測" in page.locator("#view").inner_text()

            # 5. Finance view: ledger + SVG chart + break-even
            page.locator("#main-nav button[data-nav='finance']").click()
            page.locator("#txn-amount").fill("750")
            page.locator("#txn-note").fill("DistroKid 年費")
            page.get_by_role("button", name="+ 新增收支紀錄").click()
            assert page.locator("svg.chart-svg").is_visible()
            page.locator("#sim-cost").fill("1000")
            assert "8,600" in page.locator("#net").inner_text()
            assert "6,250" in page.locator("#breakeven").inner_text()

            # 6. Backup export + V1.0 backup import migration
            with page.expect_download() as dl_bak:
                page.get_by_role("button", name="匯出備份").click()
            v2_backup = json.loads(Path(dl_bak.value.path()).read_text(encoding="utf-8"))
            assert v2_backup["version"] == 2
            assert v2_backup["tracks"][0]["title"] == "Rainy Overpass V2"
            assert v2_backup["tracks"][0]["released"] is True

            v1_sample = {
                "tracks": [
                    {
                        "id": "legacy-1",
                        "title": "Legacy V1 Night",
                        "genre": "night",
                        "prompt": "Legacy prompt",
                        "cover": "Legacy cover",
                        "provider": "Noiz",
                        "license": "Valid",
                        "checks": {"plan": True, "distribution": False, "original": False, "quality": False, "art": False, "policy": False},
                        "released": False,
                        "date": "",
                        "url": "",
                        "notes": "From V1",
                        "streams": 300,
                        "created": "2026-12-20T00:00:00.000Z",
                    }
                ],
                "transactions": [],
                "settings": {"target": 20000, "rateLow": 0.003, "rateHigh": 0.005, "fx": 32, "cost": 0},
                "created": "2026-12-20T00:00:00.000Z",
            }
            v1_file = td_path / "v1_backup.json"
            v1_file.write_text(json.dumps(v1_sample), encoding="utf-8")
            page.on("dialog", lambda d: d.accept())
            page.locator("#importInput").set_input_files(str(v1_file))
            page.wait_for_function("document.querySelector('#toast').textContent.includes('V1.0')")
            page.locator("#main-nav button[data-nav='library']").click()
            assert "Legacy V1 Night" in page.locator("#view").inner_text()

            # 7. Mobile viewport (390x844) overflow check across all 6 tabs
            mobile = browser.new_page(viewport={"width": 390, "height": 844}, device_scale_factor=2)
            mobile.on("pageerror", lambda e: errors.append(f"MOBILE_PAGEERROR: {e}"))
            mobile.goto(base_url, wait_until="networkidle")
            for nav_id in ["dash", "create", "library", "release", "promo", "finance"]:
                mobile.locator(f"#main-nav button[data-nav='{nav_id}']").click()
                overflow = mobile.evaluate("document.documentElement.scrollWidth > window.innerWidth")
                assert not overflow, f"Mobile horizontal overflow detected on tab: {nav_id}"

            browser.close()

    httpd.shutdown()
    assert not errors, f"Browser errors occurred: {errors}"
    print("PASS: V2.0 PWA manifest/SW, custom genre, multi-tool prompts, real WAV Web Audio QC, real PNG Cover QC, A/B takes, EP project & MD sheet, Auto Lab promo, SVG finance chart, V1->V2 backup migration, and mobile 390x844 zero-overflow across all 6 views!")


if __name__ == "__main__":
    run_e2e()
