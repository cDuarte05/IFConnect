"""Teste do percurso público com a API e o Vite iniciados e o seed local aplicado."""
import re
from os import environ
from playwright.sync_api import expect, sync_playwright

with sync_playwright() as playwright:
    browser = playwright.chromium.launch(executable_path=environ.get("CHROMIUM_PATH"))
    page = browser.new_page()
    page.goto("http://127.0.0.1:5173/", wait_until="domcontentloaded")
    artigo = page.locator('a[href^="/publicacoes/"]').first
    artigo.click()
    expect(page).to_have_url(re.compile(r"/publicacoes/[^/]+$"))
    expect(page.locator("h1")).to_be_visible()
    page.goto("http://127.0.0.1:5173/vitrine", wait_until="domcontentloaded")
    page.locator('a[href^="/vitrine/"]').first.click()
    expect(page.get_by_text("Apoiar este projeto", exact=True)).to_be_visible()
    expect(page.get_by_role("link", name="entrar", exact=True).last).to_be_visible()
    # Reproduz o retorno hospedado sem efetuar uma cobrança.
    campanha_url = page.url
    page.evaluate("localStorage.setItem('usuario', JSON.stringify({id:'teste', nome:'Leitora'}))")
    page.route("**/api/doacoes/status/*", lambda route: route.fulfill(json={"status": "approved", "credited": 3500}))
    page.goto(campanha_url + "?apoio=teste", wait_until="domcontentloaded")
    expect(page.get_by_role("status")).to_contain_text("Pagamento confirmado")
    expect(page.get_by_role("status")).to_contain_text("35,00")
    browser.close()
