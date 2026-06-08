import json
import os
import re
import urllib.request
from pathlib import Path
from urllib.parse import urljoin

USER_AGENT = "Mozilla/5.0 (compatible; SupplierCollector/1.0)"
PHONE_RE = re.compile(r"\+?7[\s\-()]*\d{3}[\s\-()]*\d{3}[\s\-]*\d{2}[\s\-]*\d{2}")
EMAIL_RE = re.compile(r"[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}")
TAG_RE = re.compile(r"<[^>]+>")
TITLE_RE = re.compile(r"<title[^>]*>(.*?)</title>", re.IGNORECASE | re.DOTALL)
HREF_RE = re.compile(r'href=["\']([^"\']+)["\']', re.IGNORECASE)


def _download(url: str, timeout: int = 20) -> str:
    request = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    with urllib.request.urlopen(request, timeout=timeout) as response:
        charset = response.headers.get_content_charset() or "utf-8"
        return response.read().decode(charset, errors="ignore")


def _html_to_text(html: str) -> str:
    without_scripts = re.sub(r"<(script|style)[^>]*>.*?</\1>", " ", html, flags=re.DOTALL | re.IGNORECASE)
    text = TAG_RE.sub(" ", without_scripts)
    return re.sub(r"\s+", " ", text).strip()


def _llm_extract(text: str, url: str, category):
    key = os.environ.get("ANTHROPIC_API_KEY")
    if not key:
        return None
    try:
        import anthropic
    except ImportError:
        return None
    client = anthropic.Anthropic(api_key=key)
    prompt = (
        "Из текста страницы поставщика продуктов питания извлеки JSON-объект с полями "
        "name, products, city, region, phone, email, address, delivery, certificates, price. "
        "Если поля нет — null. Верни только JSON.\n\nURL: " + url + "\n\n" + text[:6000]
    )
    try:
        response = client.messages.create(
            model="claude-haiku-4-5-20251001",
            max_tokens=700,
            messages=[{"role": "user", "content": prompt}],
        )
        body = response.content[0].text
        parsed = json.loads(body[body.find("{"): body.rfind("}") + 1])
        parsed["website"] = url
        parsed["source"] = url
        parsed["category"] = category
        return parsed
    except Exception:
        return None


def _regex_extract(text: str, html: str, url: str, category):
    phone = PHONE_RE.search(text)
    email = EMAIL_RE.search(text)
    title = TITLE_RE.search(html)
    name = title.group(1).strip() if title else url
    return {
        "name": name,
        "category": category,
        "products": None,
        "city": None,
        "region": None,
        "website": url,
        "phone": phone.group(0) if phone else None,
        "email": email.group(0) if email else None,
        "address": None,
        "source": url,
        "min_order": None,
        "delivery": None,
        "certificates": None,
        "price": None,
        "notes": "Черновик из автоколлектора, требуется ручная проверка.",
    }


class Source:
    name = "base"

    def fetch(self) -> list:
        raise NotImplementedError


class StaticSource(Source):
    name = "static"

    def __init__(self, path):
        self.path = Path(path)

    def fetch(self) -> list:
        if not self.path.exists():
            return []
        return json.loads(self.path.read_text(encoding="utf-8"))


def scrape_page(url: str, category=None) -> dict:
    html = _download(url)
    text = _html_to_text(html)
    record = _llm_extract(text, url, category)
    if not record:
        record = _regex_extract(text, html, url, category)
    return record


def _detail_links(html: str, base_url: str, pattern: str, limit: int) -> list:
    matcher = re.compile(pattern, re.IGNORECASE) if pattern else None
    seen = []
    for href in HREF_RE.findall(html):
        if href.startswith(("#", "mailto:", "tel:", "javascript:")):
            continue
        absolute = urljoin(base_url, href)
        if matcher and not matcher.search(absolute):
            continue
        if absolute not in seen:
            seen.append(absolute)
        if len(seen) >= limit:
            break
    return seen


def _page_url(template: str, page: int) -> str:
    if "{page}" in template:
        return template.format(page=page)
    return template


class WebPageSource(Source):
    name = "webpage"

    def __init__(self, url, category=None):
        self.url = url
        self.category = category

    def fetch(self) -> list:
        return [scrape_page(self.url, self.category)]


class CatalogSource(Source):
    name = "catalog"

    def __init__(self, list_url, link_pattern, category=None, pages=1, limit=20):
        self.list_url = list_url
        self.link_pattern = link_pattern
        self.category = category
        self.pages = pages
        self.limit = limit

    def fetch(self) -> list:
        links = []
        for page in range(1, self.pages + 1):
            html = _download(_page_url(self.list_url, page))
            links.extend(_detail_links(html, self.list_url, self.link_pattern, self.limit))
        unique = list(dict.fromkeys(links))[: self.limit]
        records = []
        for link in unique:
            try:
                records.append(scrape_page(link, self.category))
            except Exception:
                continue
        return records
