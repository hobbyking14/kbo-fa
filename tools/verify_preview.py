"""KBO FA 현황판 렌더링 검증 + 스크린샷.

로컬 HTTP 서버를 같은 프로세스에서 띄우고 헤드리스 Chromium으로
390px(모바일) / 1440px(데스크톱) 화면을 캡처한다.
- 가로 오버플로가 생기는 요소를 찾아 출력
- data/kbo-2027-fa.json에서 직접 계산한 집계값과 화면 숫자를 비교
- 전광판의 '계약 완료 / 미계약 잔여' 버튼 → 요약 명단 펼침/접힘 동작 확인

실행: python3 tools/verify_preview.py
"""

import functools
import http.server
import json
import pathlib
import socketserver
import threading

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
PORT = 8765


def start_server():
    handler = functools.partial(
        http.server.SimpleHTTPRequestHandler, directory=str(ROOT)
    )
    handler.log_message = lambda *a, **k: None
    socketserver.TCPServer.allow_reuse_address = True
    httpd = socketserver.TCPServer(("127.0.0.1", PORT), handler)
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    return httpd


def expected_counts():
    data = json.loads((ROOT / "data" / "kbo-2027-fa.json").read_text(encoding="utf-8"))
    players = data["players"]
    signed = [p for p in players if p["status"] == "계약 완료"]
    remain = [p for p in players if p["status"] != "계약 완료"]
    grades = {g: len([p for p in remain if p["grade"] == g]) for g in "ABC"}
    clubs = {}
    for p in players:
        c = clubs.setdefault(p["club"], {"total": 0, "signed": 0, "remain": 0,
                                         "A": 0, "B": 0, "C": 0})
        c["total"] += 1
        if p["status"] == "계약 완료":
            c["signed"] += 1
        else:
            c["remain"] += 1
            c[p["grade"]] += 1
    return {
        "total": len(players),
        "signed": len(signed),
        "remain": len(remain),
        "watch": len([p for p in players if p.get("watch")]),
        "grades": grades,
        "clubs": clubs,
        "names": [p["name"] for p in players],
    }


def overflow_report(page):
    return page.evaluate(
        """() => {
            const vw = document.documentElement.clientWidth;
            const docW = Math.max(document.documentElement.scrollWidth,
                                  document.body.scrollWidth);
            const offenders = [];
            document.querySelectorAll('*').forEach(el => {
                const r = el.getBoundingClientRect();
                if (r.width === 0 && r.height === 0) return;
                if (r.right > vw + 1 || r.left < -1) {
                    let p = el.parentElement, scrollable = false;
                    while (p) {
                        const st = getComputedStyle(p);
                        if ((st.overflowX === 'auto' || st.overflowX === 'scroll')) { scrollable = true; break; }
                        p = p.parentElement;
                    }
                    if (scrollable) return;
                    offenders.push({
                        tag: el.tagName.toLowerCase(),
                        cls: (el.className || '').toString().slice(0, 60),
                        left: Math.round(r.left), right: Math.round(r.right)
                    });
                }
            });
            return {
                vw,
                docW,
                horizontalOverflow: docW > vw,
                offenders: offenders.slice(0, 12)
            };
        }"""
    )


def read_board(page):
    return page.evaluate(
        """() => {
            const t = s => (document.querySelector(s)?.textContent || '').trim().replace(/\\s+/g, ' ');
            return {
                total: t('#ov-total'),
                signed: t('#ov-signed'),
                remain: t('#ov-remain'),
                barcap: t('#ov-barcap'),
                barWidth: document.querySelector('#ov-bar-fill').style.width,
                grades: [...document.querySelectorAll('#ov-grades .g-row')].map(el => el.textContent.replace(/\\s+/g, ' ').trim()),
                clubs: [...document.querySelectorAll('#club-summary .club-card')].map(el => ({
                    club: el.querySelector('.cc-name').textContent.trim(),
                    mid: (el.querySelector('.cc-mid')?.textContent || '').trim(),
                    remain: (el.querySelector('.cc-remain b')?.textContent || '').trim()
                })),
                jerseys: document.querySelectorAll('.player-card svg.jersey').length,
                jerseyTexts: [...new Set([...document.querySelectorAll('.player-card svg.jersey text')].map(t => t.textContent))],
                cardTitles: [...document.querySelectorAll('.player-card')].slice(0, 3).map(el => ({
                    club: el.querySelector('.pc-club').textContent.trim(),
                    name: el.querySelector('.pc-name').textContent.trim(),
                    pos: el.querySelector('.pc-pos').textContent.trim(),
                    headBg: getComputedStyle(el.querySelector('.pc-head')).backgroundColor
                }))
            };
        }"""
    )


def drawer_checks(page, exp):
    out = {}

    def state():
        return page.evaluate(
            """() => {
                const d = document.querySelector('#drawer');
                const rows = sel => [...document.querySelectorAll(sel + ' .sum-row')].map(el => ({
                    name: el.querySelector('.sl-name b')?.textContent.trim(),
                    team: el.querySelector('.sl-team')?.textContent.replace(/\\s+/g, ' ').trim(),
                    result: el.querySelector('.sl-res')?.textContent.replace(/\\s+/g, ' ').trim()
                }));
                const t = s => document.querySelector(s);
                return {
                    open: !d.hidden,
                    title: t('#drawer-title').textContent.trim(),
                    foot: t('#drawer-foot').textContent.trim(),
                    signedHidden: t('#drawer-signed').hidden,
                    negoHidden: t('#drawer-nego').hidden,
                    signedExpanded: t('#toggle-signed').getAttribute('aria-expanded'),
                    negoExpanded: t('#toggle-nego').getAttribute('aria-expanded'),
                    signedFootLabel: t('#toggle-signed .bt-foot').textContent.trim(),
                    rows: rows('#drawer-signed').length ? rows('#drawer-signed') : rows('#drawer-nego'),
                    signedRows: document.querySelectorAll('#drawer-signed .sum-row').length,
                    negoRows: document.querySelectorAll('#drawer-nego .sum-row').length,
                    rowCount: document.querySelector('#drawer-signed').hidden
                        ? document.querySelectorAll('#drawer-nego .sum-row').length
                        : document.querySelectorAll('#drawer-signed .sum-row').length
                };
            }"""
        )

    out["initial"] = state()

    page.click("#toggle-signed")
    page.wait_for_timeout(250)
    s = state()
    out["open_signed"] = {
        k: s[k] for k in ("open", "title", "foot", "signedExpanded", "negoExpanded",
                          "signedFootLabel", "rowCount")
    }
    out["open_signed"]["rows"] = s["rows"]
    out["open_signed"]["matches_expected"] = s["rowCount"] == exp["signed"]

    page.click("#toggle-signed")
    page.wait_for_timeout(250)
    out["closed_again"] = state()

    page.click("#toggle-nego")
    page.wait_for_timeout(250)
    s = state()
    out["open_nego"] = {
        k: s[k] for k in ("open", "title", "foot", "signedExpanded", "negoExpanded",
                          "rowCount")
    }
    out["open_nego"]["matches_expected"] = s["rowCount"] == exp["remain"]
    out["open_nego"]["sample_rows"] = s["rows"][:2]

    # 명단에서 선수 클릭 → 카드로 이동
    page.click("#drawer-nego .sum-row:first-child .sum-btn")
    page.wait_for_timeout(700)
    out["row_jump"] = page.evaluate(
        """() => {
            const el = document.querySelector('.player-card.is-flash');
            return {
                flashed: !!el,
                name: el ? el.querySelector('.pc-name').textContent.trim() : null,
                inViewport: el ? (() => {
                    const r = el.getBoundingClientRect();
                    return r.top >= -20 && r.bottom <= window.innerHeight + 20;
                })() : false,
                drawerStillOpen: !document.querySelector('#drawer').hidden
            };
        }"""
    )

    page.click("#toggle-nego")  # 접고 필터 테스트로
    page.wait_for_timeout(200)
    return out


def interaction_checks(page, exp):
    """구단 카드·칩·검색·보상금 이동이 실제로 동작하는지 확인."""
    out = {}
    count = lambda sel: len(page.query_selector_all(sel))
    out["initial_cards"] = {
        "signed": count("#cards-signed .player-card"),
        "nego": count("#cards-nego .player-card"),
    }

    page.click('#club-summary .club-card[data-club="KT"]')
    page.wait_for_timeout(150)
    out["after_kt_card"] = {
        "cards": count("#cards-nego .player-card") + count("#cards-signed .player-card"),
        "expected": exp["clubs"]["KT"]["total"],
        "kt_card_pressed": page.get_attribute('#club-summary .club-card[data-club="KT"]', "aria-pressed"),
        "chip_active": page.inner_text("#club-filters .chip.is-active").strip(),
        "summary": page.inner_text("#fa-summary").strip(),
    }

    page.click('#club-filters .chip[data-club="전체"]')
    page.wait_for_timeout(150)
    out["after_all_chip"] = {
        "cards": count("#cards-nego .player-card") + count("#cards-signed .player-card"),
        "expected": exp["total"],
        "kt_card_pressed": page.get_attribute('#club-summary .club-card[data-club="KT"]', "aria-pressed"),
    }

    page.click('#grade-filters .seg-btn[data-grade="A"]')
    page.fill("#search", "김")
    page.wait_for_timeout(150)
    out["grade_a_and_kim"] = {
        "cards": count("#cards-nego .player-card") + count("#cards-signed .player-card"),
        "names": [el.inner_text().replace("\n", " ") for el in page.query_selector_all(".pc-name")],
    }
    page.fill("#search", "")
    page.click('#grade-filters .seg-btn[data-grade="전체"]')
    page.wait_for_timeout(150)

    link = page.query_selector("#cards-nego .card-link")
    if link:
        link.click()
        page.wait_for_timeout(250)
        out["jump_to_comp"] = {
            "tab": page.get_attribute("#tab-comp", "aria-selected"),
            "salary": page.input_value("#comp-salary"),
            "grade_active": page.inner_text("#comp-grade .seg-btn.is-active").strip(),
            "output_len": len(page.inner_text("#comp-output")),
        }
    page.click("#tab-fa")
    page.wait_for_timeout(150)
    return out


def main():
    httpd = start_server()
    exp = expected_counts()
    results = {}

    with sync_playwright() as p:
        browser = p.chromium.launch()

        # --- 모바일 360px : 오버플로 + 상호작용 ---
        ctx360 = browser.new_context(viewport={"width": 360, "height": 800},
                                     device_scale_factor=2, is_mobile=True, has_touch=True)
        page360 = ctx360.new_page()
        page360.goto(f"http://127.0.0.1:{PORT}/index.html", wait_until="networkidle")
        page360.wait_for_selector("#club-summary .club-card")
        page360.wait_for_timeout(300)
        ov360 = overflow_report(page360)
        drawers = drawer_checks(page360, exp)
        interactions = interaction_checks(page360, exp)
        ctx360.close()

        # --- 390 / 1440 스크린샷 ---
        for label, width, height, scale in (
            ("mobile", 390, 844, 2),
            ("desktop", 1440, 900, 1),
        ):
            ctx = browser.new_context(
                viewport={"width": width, "height": height},
                device_scale_factor=scale,
                is_mobile=(label == "mobile"),
                has_touch=(label == "mobile"),
            )
            page = ctx.new_page()
            page.goto(f"http://127.0.0.1:{PORT}/index.html", wait_until="networkidle")
            page.wait_for_selector("#club-summary .club-card")
            page.wait_for_timeout(400)

            shot = ROOT / f"preview-{label}.png"
            page.screenshot(path=str(shot), full_page=True)
            board = read_board(page)

            # 요약 명단 펼친 상태도 함께 기록
            page.click("#toggle-nego")
            page.wait_for_timeout(300)
            page.screenshot(path=str(ROOT / f"preview-{label}-summary.png"), full_page=True)
            ov_open = overflow_report(page)

            results[label] = {
                "overflow": overflow_report(page),
                "overflow_with_summary_open": ov_open,
                "board": board,
                "shot": str(shot),
            }
            ctx.close()

        # --- 탭2·탭3 화면 ---
        for label, width, height, scale, mobile in (
            ("mobile", 390, 844, 2, True),
            ("desktop", 1440, 900, 1, False),
        ):
            ctx = browser.new_context(viewport={"width": width, "height": height},
                                      device_scale_factor=scale,
                                      is_mobile=mobile, has_touch=mobile)
            page = ctx.new_page()
            for tab in ("comp", "cap"):
                page.goto(f"http://127.0.0.1:{PORT}/index.html#{tab}",
                          wait_until="networkidle")
                page.wait_for_timeout(450)
                page.screenshot(path=str(ROOT / f"preview-{label}-tab{2 if tab == 'comp' else 3}.png"),
                                full_page=True)
            ctx.close()

        browser.close()

    httpd.shutdown()

    print("=== data 기준 집계 ===")
    print(json.dumps({k: v for k, v in exp.items() if k != "names"}, ensure_ascii=False, indent=1))

    print("\n=== 360px 오버플로 ===")
    print(json.dumps(ov360, ensure_ascii=False))

    print("\n=== 요약 명단(드로어) 동작 ===")
    print(json.dumps(drawers, ensure_ascii=False, indent=1))

    print("\n=== 상호작용 ===")
    print(json.dumps(interactions, ensure_ascii=False, indent=1))

    for label, r in results.items():
        print(f"\n=== {label} ===")
        print(json.dumps(r, ensure_ascii=False, indent=1))


if __name__ == "__main__":
    main()
