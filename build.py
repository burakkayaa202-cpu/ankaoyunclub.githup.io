#!/usr/bin/env python3
"""Anka APK: Blogger teması (theme.xml) -> GitHub Pages (index.html + posts.json)

Kullanım:
  python build.py                 # theme.xml + posts.json -> _site/
  python build.py --fetch         # önce Blogger'dan yazı/sayfaları çekip posts.json üretir
  python build.py --out klasor
"""
import json, os, re, shutil, sys, urllib.request
from urllib.parse import urlparse

SITE = "https://ankaoyunclub.blogspot.com"
HERE = os.path.dirname(os.path.abspath(__file__))


def rewrite_links(s):
    s = re.sub(r"https?://ankaoyunclub\.blogspot\.com/p/([\w.-]+?)\.html(?:\?m=1)?", r"#/p/\1", s)
    s = re.sub(r"https?://ankaoyunclub\.blogspot\.com/\d{4}/\d{2}/([\w.-]+?)\.html(?:\?m=1)?", r"#/post/\1", s)
    s = re.sub(r"/search/label/([^'\"?&\s<>]+)(?:\?max-results=\d+)?", r"#/label/\1", s)
    return s


# ---------------- Blogger -> posts.json ----------------
def fetch_json(url):
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
    with urllib.request.urlopen(req, timeout=60) as r:
        return json.load(r)


def feed_entries(kind):
    out, start = [], 1
    while True:
        d = fetch_json(f"{SITE}/feeds/{kind}/default?alt=json&max-results=150&start-index={start}")
        es = d.get("feed", {}).get("entry", [])
        out += es
        if len(es) < 150:
            return out
        start += 150


def convert_entry(e, typ):
    href = next((l["href"] for l in e.get("link", []) if l.get("rel") == "alternate"), "")
    path = urlparse(href).path
    slug = re.sub(r"\.html$", "", path.rsplit("/", 1)[-1]) or "index"
    html = (e.get("content") or e.get("summary") or {}).get("$t", "")
    img = (e.get("media$thumbnail") or {}).get("url", "")
    if img:
        img = re.sub(r"/s72(-c)?/", "/w640/", img)
    else:
        m = re.search(r"<img[^>]+src=[\"']([^\"']+)", html)
        img = m.group(1) if m else ""
    return {
        "type": typ,
        "slug": slug,
        "path": path,
        "title": (e.get("title") or {}).get("$t", slug),
        "date": (e.get("published") or {}).get("$t", ""),
        "labels": [c.get("term", "") for c in e.get("category", [])],
        "image": img,
        "html": rewrite_links(html),
    }


def fetch_posts(dest):
    posts = [convert_entry(e, "post") for e in feed_entries("posts")]
    pages = [convert_entry(e, "page") for e in feed_entries("pages")]
    allp = posts + pages
    with open(dest, "w", encoding="utf-8") as f:
        json.dump(allp, f, ensure_ascii=False)
    print(f"posts.json: {len(posts)} yazı, {len(pages)} sayfa")


# ---------------- theme.xml -> index.html ----------------
def warn_patch(src, old, new, name):
    if old not in src:
        print("UYARI: yama uygulanamadı ->", name)
        return src
    return src.replace(old, new)


def warn_re(src, pat, new, name):
    out, n = re.subn(pat, new, src, flags=re.S)
    if not n:
        print("UYARI: yama uygulanamadı ->", name)
    return out


def convert_theme(src, runtime):
    src = re.sub(r"^\s*<\?xml[^>]*\?>\s*", "", src)
    src = re.sub(r"<!DOCTYPE html>", "", src, count=1)
    src = re.sub(r"<html\b[^>]*>", '<!DOCTYPE html>\n<html lang="tr">', src, count=1)
    src = src.replace("<head>", '<head>\n<meta charset="utf-8"/>', 1)
    src = src.replace("<title><data:view.title.escaped/></title>", "<title>Anka APK</title>")
    src = re.sub(r"<b:include data='blog' name='all-head-content'/>", "", src)

    # Skin -> <style>
    src = re.sub(r"<b:skin><!\[CDATA\[(.*?)\]\]></b:skin>", lambda m: "<style>" + m.group(1) + "</style>", src, flags=re.S)

    # HTML widget'ları -> içerikleri yerinde
    src = re.sub(
        r"<b:widget\b[^>]*type='HTML'[^>]*>.*?<b:widget-setting name='content'><!\[CDATA\[(.*?)\]\]></b:widget-setting>.*?</b:widget>",
        lambda m: m.group(1), src, flags=re.S)
    # Blog widget'ı -> uygulama kabı
    src = re.sub(r"<b:widget\b[^>]*type='Blog'.*?</b:widget>", '<div id="ankaApp"></div>', src, flags=re.S)
    src = re.sub(r"</?b:section\b[^>]*>", "", src)

    # XML tarzı self-closing -> HTML
    src = re.sub(r"<script\b([^<>]*?)\s*/>", r"<script\1></script>", src)
    SELF = re.compile(r"<(div|span|textarea|iframe|canvas|i|a|button|select|label|p|b|section|article|ul|li|h[1-6])\b([^<>]*?)\s*/>")
    parts = re.split(r"(<script\b[^>]*>.*?</script>|<style\b[^>]*>.*?</style>)", src, flags=re.S | re.I)
    for i in range(0, len(parts), 2):
        parts[i] = SELF.sub(r"<\1\2></\1>", parts[i])
    src = "".join(parts)

    # Linkler: Blogger URL'leri -> hash rotaları
    src = rewrite_links(src)
    src = src.replace("href='/'", "href='#/'")

    # --- JS yamaları ---
    src = warn_patch(src, "const currentPath = window.location.pathname.toLowerCase();",
                     "const currentPath = (window.ANKA_COMMENT_PATH || '').toLowerCase();", "inspector path")
    src = warn_patch(src, "const pathname = window.location.pathname.toLowerCase();",
                     "const pathname = (window.ANKA_COMMENT_PATH || '').toLowerCase();", "comments path")
    src = warn_patch(src, 'return window.location.pathname.replace(/[^a-zA-Z0-9]/g, "_");',
                     'return (window.ANKA_COMMENT_PATH || window.location.pathname).replace(/[^a-zA-Z0-9]/g, "_");', "comment key")
    src = warn_patch(src, "db.ref('cyber_comments/' + getCleanPostPath()).on('value', function(snap) {",
                     "if (window.__ankaCmRef) window.__ankaCmRef.off();\n        window.__ankaCmRef = db.ref('cyber_comments/' + getCleanPostPath());\n        window.__ankaCmRef.on('value', function(snap) {", "comments listener")
    src = warn_re(src, r"if \(!isHomePage\) \{\s*wrap\.style\.display = 'none';\s*return;\s*\}", "", "search home check")
    src = warn_patch(src, "script.src = '/feeds/posts/default?alt=json-in-script&max-results=500&callback=ankaPxCallback';", "", "search feed src")
    src = warn_patch(src, "document.body.appendChild(script);",
                     "window.ankaFeedLoad(window.ankaPxCallback, function() { finishLoad(null, true); });", "search feed load")
    src = warn_patch(src, "form.addEventListener('submit', function(e) {",
                     "form.addEventListener('submit', function(e) { e.preventDefault(); if (input.value.trim()) location.hash = '#/search/' + encodeURIComponent(input.value.trim()); return;", "search submit")
    src = warn_patch(src, "const target = document.querySelector(url);",
                     "if (url.indexOf('#/') === 0) location.hash = url;\n      let target = null; try { target = document.querySelector(url); } catch (e) {}", "quest hash")

    # Çalışma zamanı
    src = warn_patch(src, "</body>", "<script>\n" + runtime + "\n</script>\n</body>", "</body>")

    left = sorted(set(re.findall(r"<(?:b|data|expr):[\w.-]+", src)))
    if left:
        print("UYARI: kalan Blogger etiketleri:", left)
    return src


def main():
    args = sys.argv[1:]
    out = os.path.join(HERE, "_site")
    if "--out" in args:
        out = args[args.index("--out") + 1]
    posts = os.path.join(HERE, "posts.json")
    if "--fetch" in args:
        try:
            fetch_posts(posts)
        except Exception as e:
            print("UYARI: Blogger'dan çekilemedi:", e)
    if not os.path.exists(posts):
        with open(posts, "w", encoding="utf-8") as f:
            f.write("[]")
        print("UYARI: posts.json yoktu, boş oluşturuldu (--fetch ile doldur)")

    with open(os.path.join(HERE, "theme.xml"), encoding="utf-8") as f:
        theme = f.read()
    with open(os.path.join(HERE, "runtime.js"), encoding="utf-8") as f:
        runtime = f.read()

    html = convert_theme(theme, runtime)
    os.makedirs(out, exist_ok=True)
    with open(os.path.join(out, "index.html"), "w", encoding="utf-8") as f:
        f.write(html)
    shutil.copy(posts, os.path.join(out, "posts.json"))
    open(os.path.join(out, ".nojekyll"), "w").close()
    print("Hazır ->", os.path.join(out, "index.html"))


if __name__ == "__main__":
    main()
